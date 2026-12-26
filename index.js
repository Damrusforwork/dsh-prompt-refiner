/**
 * Host half of the prompt-refiner bundle.
 *
 * Registers the enchant route, a small settings store (global, under the user's
 * DSH home), a provider test route, and the optional enchant log writer.
 *
 * The Host owns every model call and every credential. The Client only sends a
 * draft, a level, a route id and the session id.
 */

import { copyFile, mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { appendFile } from 'node:fs/promises'
import { readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

/** Registered plugin name. */
export const name = 'prompt-refiner'

/** Services this plugin cannot work without. */
export const inject = ['llm', 'connection']

/** Enchant route below `/api`. */
const ROUTE = '/api/prompt-refiner'
/** Settings read/write route. */
const SETTINGS_ROUTE = '/api/prompt-refiner/settings'
/** Provider/model test route. */
const TEST_ROUTE = '/api/prompt-refiner/test'
/** Folder browser route used by the log destination picker. */
const BROWSE_ROUTE = '/api/prompt-refiner/browse'
/** Open the log folder in the OS file manager. */
const OPEN_LOG_ROUTE = '/api/prompt-refiner/open-log'

/**
 * Header every plugin route requires. A cross-site simple POST cannot set it,
 * so it blocks CSRF even when the connection cookie would be sent.
 */
const CSRF_HEADER = 'x-prompt-refiner'

/** System locations the folder browser and the log destination must never touch. */
const DENY_DIRS = [
  'c:\\windows',
  'c:\\program files',
  'c:\\program files (x86)',
  'c:\\programdata',
  'c:\\$recycle.bin',
  'c:\\system volume information',
]

/** Minimum gap between two enchant requests for one session, in milliseconds. */
const MIN_ENCHANT_INTERVAL_MS = 2000

/** Longest draft this route accepts, in characters. */
const MAX_INPUT_CHARS = 24000
/** Hard ceiling for one enchant request. */
const TIMEOUT_MS = 180000
/** Per-level output cap; absent means the route's own default. */
const MAX_TOKENS = { light: 1400, standard: 4000, deep: 9000 }

/** Directory and file that hold this plugin's global settings. */
const SETTINGS_DIR = join(homedir(), '.dsh', 'prompt-refiner')
const SETTINGS_FILE = join(SETTINGS_DIR, 'settings.json')

/** Built-in Standard headings: five concise aspects. */
const DEFAULT_STANDARD_HEADINGS = [
  'Goal',
  'Context',
  'Scope / Deferred',
  'Acceptance',
  'Final report',
]

/** Built-in Deep headings: the original ten aspects. */
const DEFAULT_DEEP_HEADINGS = [
  'goal',
  'context',
  'scope and prohibitions',
  'evidence rules',
  'phases',
  'subagent split',
  'output shape',
  'acceptance',
  'failure policy',
  'final report',
]

/** Guard rules injected before the headings for Standard and Deep. */
const DEFAULT_GUARD_RULES = [
  '1. ห้ามเดา ห้ามแต่งเติมข้อมูล และห้ามเปลี่ยนเจตนาเดิมเด็ดขาด',
  '2. ย้ายเฉพาะข้อมูลที่มีในข้อความดิบไปลงแต่ละหัวข้อ ใช้คำของฉันให้มากที่สุด',
  '3. หัวข้อไหนไม่มีข้อมูล ให้ใส่ "[[NEEDS_INFO]]" หรือถามฉันกลับสั้นๆ แทนการคิดเอง',
  '4. จุดที่ตีความได้หลายทาง ให้ระบุเป็นข้อๆ ให้ฉันเลือก',
  '5. ก่อนส่งฉบับเต็ม ให้เขียน "ความเข้าใจของฉัน" 1-2 ประโยค เพื่อให้ฉันเช็กเจตนา',
].join('\n')

/** Rules that stop an enhancer from padding or inventing. */
const HONESTY = [
  'Never invent file paths, commands, accounts, numbers, or requirements. When a needed fact is missing, add an instruction for the executing agent to stop and ask instead of guessing.',
  'Do not paste the contents of files the draft already names. Reference the path and tell the agent to read it.',
  'Prefer a checkable condition over an adjective: "every step has one UAT item and an evidence file", not "test thoroughly".',
  'Keep rules consistent. If two rules could contradict, state the condition that decides.',
  'Never add a rule about a topic the draft does not touch. Shorter prompts are followed more completely.',
]

/** Defaults for every settings group. */
const DEFAULT_SETTINGS = {
  version: 1,
  model: { mode: 'dsh', provider: '', model: '', customId: '' },
  headings: {
    standard: DEFAULT_STANDARD_HEADINGS.slice(),
    deep: DEFAULT_DEEP_HEADINGS.slice(),
  },
  guardRules: { text: DEFAULT_GUARD_RULES, standard: true, deep: true },
  logging: { enabled: false, dir: '', format: 'jsonl', maxChars: 20000, title: 'prompt-refiner' },
  customProviders: [],
}

/** Small JSON response helper. */
function respond(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/** Failure response in the one shape the Client reads. */
function fail(status, code, message) {
  return respond(status, { ok: false, error: { code, message } })
}

/** Reject a value that is not a usable non-empty string. */
function isText(value, limit) {
  return typeof value === 'string' && value.trim() !== '' && value.length <= limit
}

/** Trim to a string, or return the fallback. */
function str(value, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

/** Bound an integer field. */
function int(value, fallback, min, max) {
  const parsed = typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : NaN
  if (Number.isNaN(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}

/**
 * Reject a request that lacks this plugin's header or comes from another origin.
 * @param request - buffered Request from the connection fetch channel.
 * @returns a refusal Response, or null when the request may continue.
 */
function guard(request) {
  if (request.headers.get(CSRF_HEADER) !== '1') {
    return fail(403, 'csrf', 'the request must carry the x-prompt-refiner header')
  }
  const origin = request.headers.get('origin')
  if (origin !== null && origin !== '') {
    let sameOrigin = false
    try {
      sameOrigin = new URL(origin).host === request.headers.get('host')
    } catch {
      sameOrigin = false
    }
    if (!sameOrigin) return fail(403, 'csrf', 'cross-origin request refused')
  }
  return null
}

/** True when a path is a drive root or a denied system directory. */
function isDeniedPath(target) {
  const normalized = resolve(target).toLowerCase().replace(/[\\/]+$/, '')
  if (/^[a-z]:$/.test(normalized)) return true
  return DENY_DIRS.some(prefix => normalized === prefix || normalized.startsWith(`${prefix}\\`))
}

/** True when child is equal to or inside parent. */
function isWithin(parent, child) {
  const rel = relative(resolve(parent), resolve(child))
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

/**
 * Reject symlinks/junctions that escape the allowed roots, and keep user
 * folders inside the home directory or the current process workspace.
 */
async function checkAllowedDir(target) {
  const resolved = resolve(target)
  if (isDeniedPath(resolved)) throw new Error('that folder is a system directory')
  let real = resolved
  try {
    real = await realpath(resolved)
  } catch (error) {
    if (error !== null && typeof error === 'object' && error.code === 'ENOENT') {
      let current = dirname(resolved)
      const tail = [basename(resolved)]
      while (true) {
        try {
          real = join(await realpath(current), ...tail.reverse())
          break
        } catch (inner) {
          if (inner === null || typeof inner !== 'object' || inner.code !== 'ENOENT') throw inner
          const parent = dirname(current)
          if (parent === current) {
            real = resolved
            break
          }
          tail.push(basename(current))
          current = parent
        }
      }
    } else {
      throw error
    }
  }
  if (isDeniedPath(real)) throw new Error('that folder resolves to a system directory')
  const roots = [homedir(), process.cwd()].filter(root => typeof root === 'string' && root !== '')
  const realRoots = []
  for (const root of roots) {
    try {
      realRoots.push(await realpath(root))
    } catch (_rootUnavailable) {
      realRoots.push(resolve(root))
    }
  }
  const allowed = realRoots.some(root => isWithin(root, real))
  if (!allowed) throw new Error('the folder must be inside the home directory or workspace')
  return real
}

/** Validate a custom endpoint: http(s) only, no embedded credentials, no metadata hosts. */
function customBaseURL(value) {
  let url
  try {
    url = new URL(String(value))
  } catch {
    throw new Error('the base URL is not a valid URL')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('the base URL must use http or https')
  if (url.username !== '' || url.password !== '') throw new Error('the base URL must not embed credentials')
  const host = url.hostname.toLowerCase()
  if (host === '169.254.169.254' || host === 'metadata.google.internal' || host === 'metadata') {
    throw new Error('the base URL points at a metadata service')
  }
  return value
}

/** Per-session enchant throttle state; bounded by pruning stale entries. */
const lastEnchantAt = new Map()

/**
 * Whether this key must wait before the next enchant.
 * @param key - session id, or a constant for session-less callers.
 * @returns true when the request is too soon after the previous one.
 */
function throttled(key) {
  const now = Date.now()
  const previous = lastEnchantAt.get(key) ?? 0
  if (now - previous < MIN_ENCHANT_INTERVAL_MS) return true
  lastEnchantAt.set(key, now)
  if (lastEnchantAt.size > 500) {
    for (const [entry, at] of lastEnchantAt) if (now - at > 60000) lastEnchantAt.delete(entry)
  }
  return false
}

/** Build one level's headings: the configured list, or that level's built-in list. */
function headingsFor(settings, level) {
  const fallback = level === 'standard' ? DEFAULT_STANDARD_HEADINGS : DEFAULT_DEEP_HEADINGS
  const configured = Array.isArray(settings.headings?.[level])
    ? settings.headings[level].map(item => str(item).trim()).filter(item => item !== '').slice(0, 24)
    : []
  return configured.length > 0 ? configured : fallback.slice()
}

/** Guard rules to prefix before the headings for the selected level. */
function guardBlock(level, guardRules) {
  const text = typeof guardRules?.text === 'string' ? guardRules.text.trim() : ''
  const applies = level === 'standard'
    ? guardRules?.standard !== false
    : level === 'deep' ? guardRules?.deep !== false : false
  return applies && text !== ''
    ? ['Guard rules (these take precedence over conflicting general instructions above):', text]
    : []
}

/** System prompt for one level; the draft arrives as the only user message. */
function systemPrompt(level, headings, guardRules) {
  const guardLines = level === 'standard'
    ? guardBlock('standard', guardRules)
    : level === 'deep' ? guardBlock('deep', guardRules) : []
  const guardActive = guardLines.length > 0
  const common = [
    'You rewrite a user\'s draft instruction into a stronger instruction for an AI coding agent running in DeepSeek Harness.',
    guardActive
      ? 'Return the rewritten instruction. Follow the Guard rules where they ask for a short understanding statement, questions, or choices; add no unrelated commentary and do not surround the result in a code fence.'
      : 'Return only the rewritten instruction. No preamble, no explanation, no closing remark, no surrounding code fence.',
    'Write in the same language as the draft. Keep the user\'s own names, paths, and wording where they are already correct.',
    'The executing agent can read files, run commands, call tools, and spawn subagents. It cannot read the user\'s mind.',
  ]
  if (level === 'light') {
    return [
      ...common,
      'Task: make the draft clearer without adding new requirements.',
      'Fix ambiguity, ordering, and vague verbs. Keep every fact the draft states. Do not add sections, headings, or rules that the draft does not already imply.',
      'Keep the length close to the draft, at most about 1.5 times.',
      ...HONESTY.slice(0, 2),
    ].join('\n')
  }
  if (level === 'standard') {
    return [
      ...common,
      'Task: restructure the draft into a prompt that covers the aspects below that matter for this task. Skip an aspect when the task genuinely does not need it; do not add empty headings.',
      ...guardLines,
      `Aspects: ${headings.join('; ')}.`,
      'Use short headings or a compact list, not prose paragraphs. Aim for two to four times the draft length.',
      'When the draft leaves out a fact the agent needs, write an instruction that tells the agent to ask for it first.',
      ...HONESTY,
    ].join('\n')
  }
  return [
    ...common,
    'Task: turn the draft into a complete working instruction for a multi-step task.',
    ...guardLines,
    `Cover every aspect below that applies: ${headings.join('; ')}.`,
    'Add these sections when they apply:',
    '- Read first: the files and rules the agent must read before acting, by path, and a rule that a file wins over any summary in the prompt.',
    '- Evidence: per claim, the exact command or file that proves it; forbid reporting success without the command and its output; name forbidden shortcuts for this task (calling an API directly, editing stored state, changing mock data, weakening a check).',
    '- Separation of duty: whoever implements must not be the one who verifies; the verifier reports pass or fail with evidence.',
    '- Phases and gates: ordered phases with the dependency between them and the point where the agent must stop and ask.',
    '- Parallel work: one owner per file, a single owner for shared files such as routes and menus, one build or dev server, and a maximum number of concurrent agents.',
    '- Deliverables: exact file names and where each result is stored.',
    '- Acceptance: a checklist a verifier can run.',
    '- Failure policy: how many retries, then what, and never relax the acceptance criteria to pass.',
    '- Final report: length, required content, and file format.',
    'Include a baseline fact for anything the task must not change, such as a commit hash or a snapshot reference.',
    ...HONESTY,
  ].join('\n')
}

/** Normalize one settings document, dropping unknown shapes. */
function normalize(input) {
  const source = input !== null && typeof input === 'object' ? input : {}
  const model = source.model !== null && typeof source.model === 'object' ? source.model : {}
  const headings = source.headings !== null && typeof source.headings === 'object' ? source.headings : {}
  const guardRules = source.guardRules !== null && typeof source.guardRules === 'object' ? source.guardRules : {}
  const logging = source.logging !== null && typeof source.logging === 'object' ? source.logging : {}
  const providers = Array.isArray(source.customProviders) ? source.customProviders : []
  const legacyHeadings = headings.enabled === true && Array.isArray(headings.items) ? headings.items : []
  const cleanHeadings = (list) => list.map(item => str(item).slice(0, 240)).filter(item => item.trim() !== '').slice(0, 24)
  const standardHeadings = cleanHeadings(Array.isArray(headings.standard) ? headings.standard : legacyHeadings)
  const deepHeadings = cleanHeadings(Array.isArray(headings.deep) ? headings.deep : legacyHeadings)
  return {
    version: 1,
    model: {
      mode: model.mode === 'custom' ? 'custom' : 'dsh',
      provider: str(model.provider),
      model: str(model.model),
      customId: str(model.customId),
    },
    headings: {
      standard: standardHeadings.length > 0 ? standardHeadings : DEFAULT_STANDARD_HEADINGS.slice(),
      deep: deepHeadings.length > 0 ? deepHeadings : DEFAULT_DEEP_HEADINGS.slice(),
    },
    guardRules: {
      text: typeof guardRules.text === 'string' ? guardRules.text.slice(0, 8000) : DEFAULT_GUARD_RULES,
      standard: guardRules.standard !== false,
      deep: guardRules.deep !== false,
    },
    logging: {
      enabled: logging.enabled === true,
      dir: str(logging.dir),
      format: logging.format === 'md' || logging.format === 'both' ? logging.format : 'jsonl',
      maxChars: int(logging.maxChars, 20000, 1000, 200000),
      title: str(logging.title, 'prompt-refiner').slice(0, 120),
    },
    customProviders: providers
      .filter(item => item !== null && typeof item === 'object')
      .map(item => ({
        id: str(item.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
        name: str(item.name).slice(0, 80),
        baseURL: str(item.baseURL).slice(0, 500),
        apiKey: str(item.apiKey),
        apiKeyEnv: str(item.apiKeyEnv).replace(/[^A-Za-z0-9_]/g, '').slice(0, 80),
        models: Array.isArray(item.models)
          ? item.models.map(id => str(id).trim().slice(0, 120)).filter(id => id !== '').slice(0, 50)
          : [],
      }))
      .filter(item => item.id !== '' && item.baseURL !== '')
      .slice(0, 20),
  }
}

/** Strip secrets before anything leaves the Host. */
async function publicSettings(ctx, settings) {
  const providers = []
  for (const item of settings.customProviders) {
    providers.push({ ...item, apiKey: '', hasKey: await hasProviderKey(ctx, item) })
  }
  return { ...settings, customProviders: providers }
}

/** Read the stored settings, falling back to defaults. */
async function loadSettings() {
  let raw
  try {
    raw = await readFile(SETTINGS_FILE, 'utf8')
  } catch (error) {
    if (error !== null && typeof error === 'object' && error.code === 'ENOENT') {
      return normalize(DEFAULT_SETTINGS)
    }
    throw new Error(`cannot read settings.json: ${error instanceof Error ? error.message : String(error)}`)
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    throw new Error(`settings.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  return normalize(parsed)
}

/** Persist the settings with owner-only permissions. */
async function saveSettings(settings) {
  await mkdir(SETTINGS_DIR, { recursive: true })
  const payload = `${JSON.stringify(settings, null, 2)}\n`
  const temp = `${SETTINGS_FILE}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temp, payload, { encoding: 'utf8', mode: 0o600 })
  try {
    // Keep a backup only when the existing file has no legacy plaintext keys;
    // a migrated file is written atomically without copying an old secret.
    let backup = false
    try {
      const previous = JSON.parse(await readFile(SETTINGS_FILE, 'utf8'))
      backup = !(Array.isArray(previous.customProviders)
        && previous.customProviders.some(item => item !== null && typeof item === 'object' && isText(item.apiKey, 500)))
    } catch (_missingOrInvalid) {
      backup = false
    }
    if (backup) {
      await copyFile(SETTINGS_FILE, `${SETTINGS_FILE}.bak`).catch(error => {
        if (error === null || typeof error !== 'object' || error.code !== 'ENOENT') throw error
      })
    }
    await rename(temp, SETTINGS_FILE)
  } catch (error) {
    await rm(temp, { force: true }).catch(() => {})
    throw error
  }
}

/** Resolve the optional DSH credential service. */
function credentialService(ctx) {
  try {
    const service = typeof ctx?.get === 'function' ? ctx.get('credentials') : undefined
    return service !== undefined && service !== null ? service : undefined
  } catch (_unavailable) {
    return undefined
  }
}

/** Record key for one custom provider API key. */
function credentialKeyFor(id) {
  return `dsh-prompt-refiner/${id}`
}

async function readStoredProviderKey(ctx, id) {
  const service = credentialService(ctx)
  if (service === undefined || typeof service.readRecord !== 'function') return ''
  try {
    const record = await service.readRecord(credentialKeyFor(id))
    return record !== null && typeof record === 'object' && record.kind === 'api-key' && typeof record.key === 'string'
      ? record.key
      : ''
  } catch (_unavailable) {
    return ''
  }
}

async function writeStoredProviderKey(ctx, id, key) {
  const service = credentialService(ctx)
  if (service === undefined || typeof service.modifyRecord !== 'function') {
    throw new Error('DSH credential store is unavailable; use the API key env var instead')
  }
  await service.modifyRecord(credentialKeyFor(id), async current => {
    const env = current !== null && typeof current === 'object' && current.kind === 'api-key'
      && current.env !== null && typeof current.env === 'object' ? current.env : undefined
    return { kind: 'api-key', key, ...env === undefined ? {} : { env } }
  })
}

async function deleteStoredProviderKey(ctx, id) {
  const service = credentialService(ctx)
  if (service === undefined || typeof service.deleteRecord !== 'function') return
  try {
    await service.deleteRecord(credentialKeyFor(id))
  } catch (_unavailable) { /* cleanup must not fail settings save */ }
}

async function hasProviderKey(ctx, provider) {
  if (isText(provider.apiKey, 500)) return true
  return isText(await readStoredProviderKey(ctx, provider.id), 500)
}

/** Small stable digest used when stored text is truncated. */
function digest(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** Keep a bounded copy: short text as-is, long text as head and tail plus a digest. */
function bounded(text, maxChars) {
  if (text.length <= maxChars) return { text, truncated: false, sha256: digest(text) }
  const head = Math.floor(maxChars * 0.6)
  const tail = maxChars - head
  return {
    text: `${text.slice(0, head)}\n…[truncated ${text.length - maxChars} chars]…\n${text.slice(-tail)}`,
    truncated: true,
    sha256: digest(text),
  }
}

/**
 * Count guard-related markers in the model output.
 * Both fields count the language-neutral marker `[[NEEDS_INFO]]` and the
 * legacy Thai placeholder spellings `[ระบุเพิ่มเติม]` and `[รอระบุเพิ่มเติม]`.
 */
function countGuardFlags(text) {
  const all = text.match(/\[\[NEEDS_INFO\]\]|\[(?:ระบุเพิ่มเติม|รอระบุเพิ่มเติม)\]/g)
  const count = all === null ? 0 : all.length
  return {
    flags: count,
    pendingFields: count,
  }
}

/** Resolve the log directory: explicit setting, else the plugin's own folder. */
function logDir(settings) {
  const configured = str(settings.logging?.dir).trim()
  if (configured === '') return join(SETTINGS_DIR, 'logs')
  if (!isAbsolute(configured)) throw new Error('the log folder must be an absolute path')
  const target = resolve(configured)
  if (isDeniedPath(target)) throw new Error('the log folder must not be a system directory')
  return target
}

/** Write one enchant record to the configured log format. */
async function writeLog(settings, record) {
  if (settings.logging?.enabled !== true) return
  const dir = logDir(settings)
  await checkAllowedDir(dir)
  const existing = await stat(dir).catch(() => null)
  if (existing !== null && !existing.isDirectory()) throw new Error('the log path is a file, not a directory')
  await mkdir(dir, { recursive: true })
  const month = record.ts.slice(0, 7)
  const format = settings.logging.format
  const jobs = []
  if (format === 'jsonl' || format === 'both') {
    jobs.push(appendFile(join(dir, `${month}.jsonl`), `${JSON.stringify(record)}\n`, 'utf8'))
  }
  if (format === 'md' || format === 'both') {
    const block = [
      `## ${record.ts} — ${record.title}`,
      '',
      `- level: \`${record.level}\``,
      `- model: \`${record.model}\` (${record.provider})`,
      `- session: \`${record.sessionId ?? ''}\``,
      `- flags: ${record.flags ?? 0}`,
      `- pendingFields: ${record.pendingFields ?? 0}`,
      `- before: ${record.before.chars} chars${record.before.truncated ? ' (truncated, sha256 ' + record.before.sha256 + ')' : ''}`,
      `- after: ${record.after.chars} chars${record.after.truncated ? ' (truncated, sha256 ' + record.after.sha256 + ')' : ''}`,
      '',
      '### Before',
      '',
      '```text',
      record.before.text,
      '```',
      '',
      '### After',
      '',
      '```text',
      record.after.text,
      '```',
      '',
    ].join('\n')
    jobs.push(appendFile(join(dir, `${month}.md`), block, 'utf8'))
  }
  await Promise.all(jobs)
}

/**
 * Collect the assistant text of one stream, rejecting a failed finish.
 * @param chunks - raw chunk stream from `ctx.llm.stream`.
 * @param signal - request-owned cancellation.
 * @returns the trimmed assistant text.
 */
async function collectText(chunks, signal) {
  let text = ''
  let failure
  for await (const chunk of chunks) {
    if (signal.aborted) throw new Error('request aborted')
    if (chunk.type === 'text-delta') text += chunk.text
    else if (chunk.type === 'finish' && (chunk.reason.kind === 'error' || chunk.reason.kind === 'aborted')) {
      failure = chunk.reason.failure
    }
  }
  if (failure !== undefined) {
    const error = new Error(failure.message)
    error.code = failure.code
    throw error
  }
  const trimmed = text.trim()
  if (trimmed === '') throw new Error('the model returned no text')
  return trimmed
}

/** Call one custom OpenAI-compatible chat endpoint and return its text. */
async function callCustom(entry, model, system, text, maxTokens, signal) {
  const base = customBaseURL(entry.baseURL).replace(/\/+$/, '')
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'content-type': 'application/json',
      ...entry.apiKey === '' ? {} : { authorization: `Bearer ${entry.apiKey}` },
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: text },
      ],
    }),
    signal,
  })
  const raw = await response.text()
  let data = null
  try { data = JSON.parse(raw) } catch { data = null }
  if (!response.ok) {
    // Only a provider-authored message travels further; raw bodies may contain
    // HTML, internal paths, or reflected input.
    const detail = typeof data?.error?.message === 'string' ? data.error.message.slice(0, 200) : ''
    throw new Error(`custom provider HTTP ${response.status}${detail === '' ? '' : `: ${detail}`}`)
  }
  const content = data?.choices?.[0]?.message?.content
  if (typeof content !== 'string' || content.trim() === '') throw new Error('the custom provider returned no text')
  return content.trim()
}

/** Resolve one custom provider entry by id, preferring an env reference over the stored key. */
async function customEntry(ctx, settings, id, overrideKey) {
  const entry = settings.customProviders.find(item => item.id === id)
  if (entry === undefined) throw new Error(`unknown custom provider "${id}"`)
  const fromEnv = entry.apiKeyEnv === '' || entry.apiKeyEnv === undefined ? undefined : process.env[entry.apiKeyEnv]
  const stored = isText(entry.apiKey, 500) ? entry.apiKey : await readStoredProviderKey(ctx, entry.id)
  const key = isText(overrideKey, 500) ? overrideKey : isText(fromEnv, 500) ? fromEnv : stored
  return { ...entry, apiKey: key }
}

/** Resolve a provider sent from an unsaved Settings draft for one test call. */
async function draftCustomEntry(ctx, settings, draft) {
  const id = str(draft.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
  const saved = settings.customProviders.find(item => item.id === id)
  const savedKey = saved !== undefined && isText(saved.apiKey, 500)
    ? saved.apiKey
    : id === '' ? '' : await readStoredProviderKey(ctx, id)
  const apiKeyEnv = str(draft.apiKeyEnv).replace(/[^A-Za-z0-9_]/g, '').slice(0, 80)
  const fromEnv = apiKeyEnv === '' ? undefined : process.env[apiKeyEnv]
  const typed = isText(draft.apiKey, 500) ? draft.apiKey : undefined
  const key = typed !== undefined
    ? typed
    : isText(fromEnv, 500)
      ? fromEnv
      : savedKey
  return {
    id: id === '' ? 'draft' : id,
    name: str(draft.name).slice(0, 80),
    baseURL: str(draft.baseURL).slice(0, 500),
    apiKey: key,
    apiKeyEnv,
    models: Array.isArray(draft.models)
      ? draft.models.map(model => str(model).trim().slice(0, 120)).filter(model => model !== '').slice(0, 50)
      : [],
  }
}

/** Answer one settings read. */
async function handleSettingsGet(ctx, request) {
  const blocked = guard(request)
  if (blocked !== null) return blocked
  let settings
  try {
    settings = await loadSettings()
  } catch (error) {
    return fail(500, 'settings-read-failed', error instanceof Error ? error.message : String(error))
  }
  return respond(200, { ok: true, settings: await publicSettings(ctx, settings) })
}

/** Answer one settings write: merge, validate, persist, return the public view. */
async function handleSettingsPut(ctx, request) {
  const blocked = guard(request)
  if (blocked !== null) return blocked
  let body
  try { body = await request.json() } catch { return fail(400, 'bad-request', 'the request body is not JSON') }
  let current
  try {
    current = await loadSettings()
  } catch (error) {
    return fail(500, 'settings-read-failed', error instanceof Error ? error.message : String(error))
  }
  const incoming = body !== null && typeof body === 'object' ? body : {}
  // API keys go to the DSH credential store, never into settings.json.
  // A provider sent without a key keeps a stored/legacy key; a typed key wins.
  if (Array.isArray(incoming.customProviders)) {
    const prepared = []
    try {
      for (const item of incoming.customProviders) {
        if (item === null || typeof item !== 'object') {
          prepared.push(item)
          continue
        }
        const id = str(item.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
        const previous = current.customProviders.find(entry => entry.id === id)
        const typed = isText(item.apiKey, 500) ? item.apiKey : ''
        const legacy = previous !== undefined && isText(previous.apiKey, 500) ? previous.apiKey : ''
        const key = typed !== '' ? typed : legacy
        if (key !== '' && id !== '') await writeStoredProviderKey(ctx, id, key)
        prepared.push({ ...item, apiKey: '' })
      }
    } catch (error) {
      return fail(503, 'credentials-unavailable', error instanceof Error ? error.message : String(error))
    }
    incoming.customProviders = prepared
  }
  const merged = normalize({ ...current, ...incoming })
  try {
    for (const provider of merged.customProviders) {
      if (provider.id !== '' && isText(provider.apiKey, 500)) {
        await writeStoredProviderKey(ctx, provider.id, provider.apiKey)
      }
      provider.apiKey = ''
    }
  } catch (error) {
    return fail(503, 'credentials-unavailable', error instanceof Error ? error.message : String(error))
  }
  try {
    for (const provider of merged.customProviders) customBaseURL(provider.baseURL)
    if (merged.logging.dir !== '') await checkAllowedDir(logDir(merged))
  } catch (error) {
    return fail(400, 'bad-settings', error instanceof Error ? error.message : String(error))
  }
  try {
    await saveSettings(merged)
  } catch (error) {
    return fail(500, 'settings-write-failed', error instanceof Error ? error.message : String(error))
  }
  const removedIds = current.customProviders
    .map(entry => entry.id)
    .filter(id => id !== '' && !merged.customProviders.some(entry => entry.id === id))
  for (const id of removedIds) await deleteStoredProviderKey(ctx, id)
  return respond(200, { ok: true, settings: await publicSettings(ctx, merged) })
}

/** List one directory for the folder picker: its sub-directories and parent. */
async function handleBrowse(request) {
  const blocked = guard(request)
  if (blocked !== null) return blocked
  const requested = new URL(request.url).searchParams.get('path')
  const target = resolve(str(requested, '').trim() === '' ? homedir() : str(requested))
  if (isDeniedPath(target)) return fail(403, 'browse-denied', 'that folder is not browsable')
  try {
    await checkAllowedDir(target)
  } catch (error) {
    return fail(403, 'browse-denied', error instanceof Error ? error.message : String(error))
  }
  try {
    const entries = await readdir(target, { withFileTypes: true })
    const dirs = entries
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
      .sort((left, right) => left.localeCompare(right))
      .slice(0, 500)
    const parent = dirname(target)
    return respond(200, { ok: true, path: target, parent: parent === target ? null : parent, dirs })
  } catch (error) {
    return fail(400, 'browse-failed', error instanceof Error ? error.message : String(error))
  }
}

/** Open a folder with the platform file manager (no shell interpolation). */
async function openFolder(dir) {
  const command = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
  await new Promise((resolvePromise, reject) => {
    const child = spawn(command, [dir], { detached: true, stdio: 'ignore' })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolvePromise()
    })
  })
}

/** Create/open the configured log folder after validating it. */
async function handleOpenLog(ctx, request) {
  const blocked = guard(request)
  if (blocked !== null) return blocked
  let settings
  try {
    settings = await loadSettings()
  } catch (error) {
    return fail(500, 'settings-read-failed', error instanceof Error ? error.message : String(error))
  }
  try {
    const dir = logDir(settings)
    await checkAllowedDir(dir)
    const existing = await stat(dir).catch(() => null)
    if (existing !== null && !existing.isDirectory()) throw new Error('the log path is a file, not a directory')
    await mkdir(dir, { recursive: true })
    await openFolder(dir)
    return respond(200, { ok: true, path: dir })
  } catch (error) {
    return fail(500, 'open-log-failed', error instanceof Error ? error.message : String(error))
  }
}

/** Test one route: DSH provider/model or a custom OpenAI-compatible endpoint. */
async function handleTest(ctx, request) {
  const blocked = guard(request)
  if (blocked !== null) return blocked
  let body
  try { body = await request.json() } catch { return fail(400, 'bad-request', 'the request body is not JSON') }
  if (body === null || typeof body !== 'object') return fail(400, 'bad-request', 'the request body must be an object')
  let settings
  try {
    settings = await loadSettings()
  } catch (error) {
    return fail(500, 'settings-read-failed', error instanceof Error ? error.message : String(error))
  }
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 60000)
  try {
    const prompt = 'Reply with exactly: OK'
    let sample
    if (body.provider !== null && typeof body.provider === 'object') {
      const entry = await draftCustomEntry(ctx, settings, body.provider)
      if (entry.baseURL.trim() === '') return fail(400, 'bad-provider', 'the custom provider needs a base URL')
      try {
        customBaseURL(entry.baseURL)
      } catch (error) {
        return fail(400, 'bad-provider', error instanceof Error ? error.message : String(error))
      }
      const model = isText(body.model, 200) ? body.model : entry.models[0]
      if (model === undefined) return fail(400, 'bad-model', 'the custom provider has no model to test')
      sample = await callCustom(entry, model, 'You are a diagnostic echo.', prompt, 32, controller.signal)
      return respond(200, { ok: true, ms: Date.now() - startedAt, sample, provider: entry.name || entry.id, model })
    }
    if (body.customProviderId !== undefined) {
      const entry = await customEntry(ctx, settings, String(body.customProviderId), body.apiKey)
      const model = isText(body.model, 200) ? body.model : entry.models[0]
      if (model === undefined) return fail(400, 'bad-model', 'the custom provider has no model to test')
      sample = await callCustom(entry, model, 'You are a diagnostic echo.', prompt, 32, controller.signal)
      return respond(200, { ok: true, ms: Date.now() - startedAt, sample, provider: entry.name, model })
    }
    const provider = str(body.provider)
    const model = str(body.model)
    if (!isText(provider, 200) || !isText(model, 200)) return fail(400, 'bad-model', 'provider and model are required')
    const chunks = ctx.llm.stream({
      provider,
      model,
      system: 'You are a diagnostic echo.',
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
      maxTokens: 32,
      ...isText(body.sessionId, 200) ? { sessionId: body.sessionId } : {},
      signal: controller.signal,
    })
    sample = await collectText(chunks, controller.signal)
    return respond(200, { ok: true, ms: Date.now() - startedAt, sample, provider, model })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return fail(502, 'test-failed', message)
  } finally {
    clearTimeout(timer)
  }
}

/** Answer one enchant request. */
async function handle(ctx, request) {
  const blocked = guard(request)
  if (blocked !== null) return blocked
  let body
  try {
    body = await request.json()
  } catch {
    return fail(400, 'bad-request', 'the request body is not JSON')
  }
  if (body === null || typeof body !== 'object') return fail(400, 'bad-request', 'the request body must be an object')
  const { text, level, provider, model, sessionId, customProviderId } = body
  if (!isText(text, MAX_INPUT_CHARS)) {
    return fail(text !== undefined && typeof text === 'string' && text.length > MAX_INPUT_CHARS ? 413 : 400,
      'bad-text', `the draft must be 1 to ${MAX_INPUT_CHARS} characters`)
  }
  if (!isText(level, 32) || MAX_TOKENS[level] === undefined) {
    return fail(400, 'bad-level', 'the level must be light, standard, or deep')
  }
  if (!isText(model, 200)) {
    return fail(400, 'bad-model', 'the model must be a non-empty string')
  }
  const custom = isText(customProviderId, 60)
  if (!custom && !isText(provider, 200)) {
    return fail(400, 'bad-model', 'the provider must be a non-empty string')
  }
  if (sessionId !== undefined && !isText(sessionId, 200)) {
    return fail(400, 'bad-session', 'the session id must be a non-empty string when supplied')
  }
  if (throttled(isText(sessionId, 200) ? sessionId : 'anonymous')) {
    return fail(429, 'rate-limited', 'please wait a moment before the next enchant')
  }

  let settings
  try {
    settings = await loadSettings()
  } catch (error) {
    return fail(500, 'settings-read-failed', error instanceof Error ? error.message : String(error))
  }
  const controller = new AbortController()
  const timer = setTimeout(() => { controller.abort() }, TIMEOUT_MS)
  const signal = request.signal === null ? controller.signal : AbortSignal.any([request.signal, controller.signal])
  try {
    let output
    let usedProvider = provider
    const system = systemPrompt(level, headingsFor(settings, level), settings.guardRules)
    if (custom) {
      const entry = await customEntry(ctx, settings, String(customProviderId))
      usedProvider = entry.name
      output = await callCustom(entry, model, system, text, MAX_TOKENS[level], signal)
    } else {
      const chunks = ctx.llm.stream({
        provider,
        model,
        system,
        messages: [{ role: 'user', content: [{ type: 'text', text }] }],
        maxTokens: MAX_TOKENS[level],
        // Auxiliary route metadata. Providers such as opencode require a
        // per-conversation routing header that the adapter derives from this
        // field, so a request without it is refused with 400 MissingSessionID.
        ...sessionId === undefined ? {} : { sessionId },
        signal,
      })
      output = await collectText(chunks, signal)
    }
    const ts = new Date().toISOString()
    const before = bounded(text, settings.logging.maxChars)
    const after = bounded(output, settings.logging.maxChars)
    const counts = countGuardFlags(output)
    const record = {
      ts,
      title: settings.logging.title,
      level,
      provider: usedProvider,
      model,
      sessionId: isText(sessionId, 200) ? sessionId : null,
      flags: counts.flags,
      pendingFields: counts.pendingFields,
      before: { ...before, chars: text.length },
      after: { ...after, chars: output.length },
    }
    let logWarning
    if (settings.logging.enabled === true) {
      try {
        await writeLog(settings, record)
      } catch (error) {
        logWarning = `log failed: ${error instanceof Error ? error.message : String(error)}`
      }
    }
    return respond(200, {
      ok: true,
      text: output,
      ...logWarning === undefined ? {} : { warning: logWarning },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return fail(502, 'llm-failed', message)
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Register the routes for this plugin's lifetime.
 * @param ctx - Host context with `llm` and `connection`.
 */
export function apply(ctx) {
  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: (request) => handle(ctx, request),
  }), 'prompt-refiner: route')
  ctx.effect(() => ctx.connection.fetch.register({
    path: SETTINGS_ROUTE,
    methods: ['GET', 'PUT'],
    requestBody: 'buffered',
    fetch: (request) => (request.method === 'PUT' ? handleSettingsPut(ctx, request) : handleSettingsGet(ctx, request)),
  }), 'prompt-refiner: settings route')
  ctx.effect(() => ctx.connection.fetch.register({
    path: TEST_ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: (request) => handleTest(ctx, request),
  }), 'prompt-refiner: test route')
  ctx.effect(() => ctx.connection.fetch.register({
    path: BROWSE_ROUTE,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: (request) => handleBrowse(request),
  }), 'prompt-refiner: browse route')
  ctx.effect(() => ctx.connection.fetch.register({
    path: OPEN_LOG_ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: (request) => handleOpenLog(ctx, request),
  }), 'prompt-refiner: open log route')
}
