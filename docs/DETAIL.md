# Prompt refiner

A composer button that rewrites the draft into a stronger prompt before you send it.

## How it works

- **Host half** (`index.js`) registers `POST /api/prompt-refiner` and calls `ctx.llm.stream()`
  with the `provider`, `model` and `sessionId` the client supplied. It composes the system
  prompt for the selected level. Model credentials stay on the Host; the browser never sees a key.
- **Client half** (`client.js`) registers a split control in `conversation.input.left`, reads the
  draft through `useInput`, and writes the result back through `inputActions.setDraft`, keeping
  the previous draft for the undo chip.

## Use it

1. Type a draft in the composer.
2. Press the **wand**. The enchant starts at once with the level and model you used last, and the
   result replaces the draft.
3. Press the **caret** beside the wand to open the **Level and model** panel. Pick a level and a
   model, then press **Confirm**.
4. Press **↩** to put the previous draft back.

The panel button only **confirms** the choice: it applies the selected level and model to the next
enchant and closes the panel. It never calls the model and never edits the draft. The wand is the
only control that runs an enchant.

The undo chip stays until you press it or enchant again. If the wand fails, the panel opens and
shows the reason, so the draft is never replaced by an error message.

The panel follows the page language (English or Thai). A Thai walkthrough lives in
[`docs/manual-th.html`](manual-th.html).

## Levels

| Level | What it changes | Typical length |
|---|---|---|
| Light | Fixes wording and order, keeps every fact, adds no sections | Close to the draft |
| Standard (Level 2) | Restructures the draft over five headings: Goal, Context, Scope / Deferred, Acceptance, Final report | 2 to 4 times the draft |
| Deep (Level 3) | Uses the original ten headings and adds evidence rules, phases and gates, owner-per-file splits, acceptance checks, a failure policy, and the final-report shape | 5 times the draft or more |

The default level is Standard. The level and the model are remembered for this page session.

Standard's five default headings are Goal, Context, Scope / Deferred, Acceptance and Final report.
Deep's ten default headings are goal, context, scope and prohibitions, evidence rules, phases,
subagent split, output shape, acceptance, failure policy and final report.

## What it will not do

- It never invents paths, commands, accounts, or numbers. When a fact is missing it writes an
  instruction that tells the agent to ask first.
- It does not copy file contents into the prompt. It references the path instead.
- It writes in the language of the draft.
- It does not read the session, the transcript, or your workspace. Only the draft it is given.

## Compatibility

- Supports DeepSeek Harness **0.2.x** and **0.3.x**.
- DSH 0.3.x moved the model catalog from `remote.session.modelCatalog()` to
  `remote.models.catalog()`. `loadModels()` checks `ctx.get('remote.models')` and calls
  `.catalog()` when present; otherwise it falls back to `remote.session.modelCatalog()`
  for DSH 0.2.x.
- The client `inject` list keeps `remote.session` so the bundle activates on both versions.
- Covered by `_verify/prompt-refiner/test-client-030.mjs` for both catalog shapes.

## Requirements

- At least one model provider configured in **Settings → Models**. The model list in the panel is
  the same list the composer shows.
- The request runs on the Host, so credentials stay there. The browser never sees a model key.
- Providers that require a routing header (for example `opencode-go`, which needs
  `x-opencode-session`) receive the conversation's `sessionId` from the client, and the Host
  forwards it to `ctx.llm.stream()`. Without it the provider answers `400 MissingSessionID`.

## Limits

- A draft longer than 24,000 characters is refused.
- One request is bounded at 180 seconds and at a per-level output-token cap
  (light 1,400 / standard 4,000 / deep 9,000).
- The result replaces the whole draft, including inline reference chips.

## Settings (Settings → Prompt refiner)

Stored on the Host at `~/.dsh/prompt-refiner/settings.json` (mode 0600) and shared by every session of the profile.

- **Saving** — edits stay in a draft. Guard rules, headings, model, providers and logging apply only after **Save settings** succeeds; **Discard changes** restores the last saved values. The Save bar is sticky and Save is disabled (dimmed, not-allowed cursor) when nothing changed. Saves are atomic (temp file then rename) with a `settings.json.bak` backup when the previous file has no legacy plaintext keys, and an unsaved page refresh/close is warned.
- **Default model** — provider/model used when a new session mounts the composer; the panel can still override it.
- **Custom providers** — OpenAI-compatible endpoints (name, base URL, API key, model ids) with a **Test** button. The API key is optional for local servers; keys are stored in the **DSH credential store** as `dsh-prompt-refiner/<provider-id>` records (never in `settings.json`) and never returned to the browser. Legacy plaintext keys migrate on Save; `apiKeyEnv` remains supported. **Test works on the unsaved draft values** (base URL, API key, models), so a new provider can be tested before Save.
- **Custom headings** — two textareas, one per level: **Standard headings** (default: Goal, Context, Scope / Deferred, Acceptance, Final report) and **Deep headings** (default: the original ten headings). Defaults appear as real, editable values; an empty list restores that level's default. Light ignores headings.
- **Guard rules** — a textarea with five default rules, optionally applied to Standard and/or Deep. The Host injects the rules into the system prompt **before the headings**. Light does not receive them. Rule 3 uses the language-neutral marker `[[NEEDS_INFO]]`; the Thai rule text can be replaced with another language as long as the marker is kept for log counters. When applied, Guard rules take precedence over the general “no preamble” instruction for the short “ความเข้าใจของฉัน” statement, questions or choices they require; unrelated commentary and a code fence around the result are still forbidden.
- **Enchant log** — optional record per enchant.

## Enchant log

One record per successful enchant, written monthly so no file grows without bound:

- Folder: empty = `~/.dsh/prompt-refiner/logs`; the **Choose folder…** button browses directories in-app (up one level, use this folder), or type an absolute path. The folder must be inside the home directory or workspace; **Open log folder** opens it in the OS file manager and shows the real path.
- File type: `.jsonl` (recommended), `.md`, or both.
- Fields: `ts`, `title`, `level`, `provider`, `model`, `sessionId`, character counts, `before` / `after`, `flags` and `pendingFields`.
- `flags` and `pendingFields` both count guard markers in the full output: `[[NEEDS_INFO]]` plus the legacy Thai markers `[ระบุเพิ่มเติม]` and `[รอระบุเพิ่มเติม]`. Both are counted before truncation.
- A log write failure still returns the enchanted text, with a `warning` in the response; the Client shows it instead of hiding the failure.
- A corrupt or unreadable `settings.json` returns an error instead of silently falling back to defaults (only a missing file uses defaults).
- Text longer than `maxChars` keeps head, tail and a `sha256`.
- Logging is **off** by default because prompts may contain secrets; keep the folder out of version control.

## Routes

```text
POST /api/prompt-refiner          enchant
GET  /api/prompt-refiner/settings read defaults (keys redacted)
PUT  /api/prompt-refiner/settings merge and persist
POST /api/prompt-refiner/test     probe a DSH route or a custom provider
GET  /api/prompt-refiner/browse   list one directory for the folder picker
POST /api/prompt-refiner/open-log open the saved log folder
```

## Editing settings by hand

`~/.dsh/prompt-refiner/settings.json` is plain JSON and the Host re-reads it on every
request, so a manual edit takes effect immediately (refresh the page so the panel and
Settings section show the new values). Keep the file mode at 0600, and avoid editing
while pressing **Save** in Settings — the form would overwrite your edit.

```json
{
  "version": 1,
  "model": { "mode": "custom", "customId": "ollama", "model": "qwen2.5-coder:32b", "provider": "" },
  "customProviders": [
    {
      "id": "ollama",
      "name": "Ollama (local)",
      "baseURL": "http://127.0.0.1:11434/v1",
      "apiKey": "",
      "models": ["qwen2.5-coder:32b"]
    }
  ],
  "headings": {
    "standard": ["Goal", "Context", "Scope / Deferred", "Acceptance", "Final report"],
    "deep": ["goal", "context", "scope and prohibitions", "evidence rules", "phases", "subagent split", "output shape", "acceptance", "failure policy", "final report"]
  },
  "guardRules": {
    "text": "1. ห้ามเดา ห้ามแต่งเติมข้อมูล และห้ามเปลี่ยนเจตนาเดิมเด็ดขาด\n2. ย้ายเฉพาะข้อมูลที่มีในข้อความดิบไปลงแต่ละหัวข้อ ใช้คำของฉันให้มากที่สุด\n3. หัวข้อไหนไม่มีข้อมูล ให้ใส่ \"[[NEEDS_INFO]]\" หรือถามฉันกลับสั้นๆ แทนการคิดเอง\n4. จุดที่ตีความได้หลายทาง ให้ระบุเป็นข้อๆ ให้ฉันเลือก\n5. ก่อนส่งฉบับเต็ม ให้เขียน \"ความเข้าใจของฉัน\" 1-2 ประโยค เพื่อให้ฉันเช็กเจตนา",
    "standard": true,
    "deep": true
  },
  "logging": { "enabled": false, "dir": "", "format": "jsonl", "maxChars": 20000, "title": "prompt-refiner" }
}
```

## Security notes

- Every route requires the `x-prompt-refiner: 1` header and ignores cross-origin requests.
- `/browse` and the log destination are limited to the home directory or workspace; drive roots, system directories, and symlinks/junctions escaping those roots are refused (and the log destination must never be a file).
- Custom providers accept `http`/`https` only, reject embedded credentials and metadata hosts, and never echo raw response bodies.
- One enchant per session every two seconds.
- API keys live in the DSH credential store or come from an `apiKeyEnv` environment variable; a missing credential service rejects a new key instead of falling back to plaintext.
- An active enchant can be stopped from the composer (AbortController); the Host/model request receives the abort signal.

## Where it lives

- Source: `<workspace>/plugins/dsh-prompt-refiner`
- Installed into the `desktop` profile as a link (`dsh-prompt-refiner` → this folder).
  Editing `index.js` needs a plugin reload (toggle the bundle or restart DSH); editing
  `client.js` needs only a page refresh.
- Docs: [`manual-th.html`](manual-th.html) (Thai), [`manual-en.html`](manual-en.html),
  [`install-th.html`](install-th.html), [`install-en.html`](install-en.html).
