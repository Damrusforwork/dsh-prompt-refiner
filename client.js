/**
 * Client half of the prompt-refiner bundle.
 *
 * One split control in the composer toolbar: the wand runs an enchant at once
 * with the remembered level and model, the caret opens the panel that chooses
 * them. The draft is read through `useInput` and replaced through
 * `inputActions.setDraft`.
 */
window.__ModuleLoader__.load({
  id: 'dsh-prompt-refiner',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Optional portal; without it the panel renders inside the composer card. */
    let createPortal
    try {
      createPortal = require('react-dom').createPortal
    } catch (_unavailable) {
      createPortal = undefined
    }

    /** Dictionary namespace owned by this plugin. */
    const NS = 'promptRefiner'
    /** Host route registered by this bundle's Host half. */
    const ROUTE = '/api/prompt-refiner'
    /** Settings read/write route. */
    const SETTINGS_ROUTE = '/api/prompt-refiner/settings'
    /** Provider/model test route. */
    const TEST_ROUTE = '/api/prompt-refiner/test'
    /** Folder browser route used by the log destination picker. */
    const BROWSE_ROUTE = '/api/prompt-refiner/browse'
    /** Open the configured log folder in the OS file manager. */
    const OPEN_LOG_ROUTE = '/api/prompt-refiner/open-log'
    /** Header every plugin route requires (CSRF guard). */
    const CSRF = { 'x-prompt-refiner': '1' }
    /** Available levels, in the order the panel shows them. */
    const LEVELS = ['light', 'standard', 'deep']

    /** Built-in Standard headings. */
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

    /** Default guard rules injected before the headings. */
    const DEFAULT_GUARD_RULES = [
      '1. ห้ามเดา ห้ามแต่งเติมข้อมูล และห้ามเปลี่ยนเจตนาเดิมเด็ดขาด',
      '2. ย้ายเฉพาะข้อมูลที่มีในข้อความดิบไปลงแต่ละหัวข้อ ใช้คำของฉันให้มากที่สุด',
      '3. หัวข้อไหนไม่มีข้อมูล ให้ใส่ "[ระบุเพิ่มเติม]" หรือถามฉันกลับสั้นๆ แทนการคิดเอง',
      '4. จุดที่ตีความได้หลายทาง ให้ระบุเป็นข้อๆ ให้ฉันเลือก',
      '5. ก่อนส่งฉบับเต็ม ให้เขียน "ความเข้าใจของฉัน" 1-2 ประโยค เพื่อให้ฉันเช็กเจตนา',
    ].join('\n')

    /** Route stored in the Host settings, or null when nothing is configured. */
    function storedRoute(stored) {
      const model = stored === null || stored === undefined ? null : stored.model
      if (model === null || model === undefined) return null
      if (model.mode === 'custom' && model.customId !== '' && model.model !== '') {
        return { provider: `custom:${model.customId}`, model: model.model }
      }
      if (model.provider !== '' && model.model !== '') return { provider: model.provider, model: model.model }
      return null
    }

    /** DSH catalog groups plus one group per configured custom provider. */
    function mergeGroups(groups, stored) {
      const merged = Array.isArray(groups) ? groups.slice() : []
      const providers = stored !== null && stored !== undefined && Array.isArray(stored.customProviders)
        ? stored.customProviders
        : []
      for (const provider of providers) {
        if (!Array.isArray(provider.models) || provider.models.length === 0) continue
        merged.push({
          id: `custom:${provider.id}`,
          name: provider.name === '' ? provider.id : provider.name,
          models: provider.models.map(id => ({ id, name: id })),
        })
      }
      return merged
    }

    const EN = {
      trigger: 'Enchant prompt',
      settings: 'Level and model',
      title: 'Enchant prompt',
      levels: 'Level',
      light: 'Light',
      lightDesc: 'Fix wording, keep the content.',
      standard: 'Standard',
      standardDesc: 'Five headings: goal, context, scope, acceptance, report.',
      deep: 'Deep',
      deepDesc: 'Old ten headings plus evidence, phases and owners.',
      model: 'Model',
      modelLoading: 'Loading models…',
      modelFailed: 'The model list is unavailable.',
      empty: 'Write a draft first.',
      noModel: 'Choose a model first.',
      run: 'Enchant',
      confirm: 'Confirm',
      busy: 'Enchanting…',
      cancel: 'Cancel',
      failed: 'The enchant request failed.',
      undo: 'Undo enchant',
      hint: 'These settings apply to the next enchant — press the wand to run it.',
      setLoading: 'Loading settings…',
      setTitle: 'Prompt refiner',
      setIntro: 'Defaults used by the composer button. Settings live on the Host and apply to every session of this profile.',
      setModelTitle: 'Default model',
      setModelHint: 'Used when a new session mounts the composer; the panel can still override it.',
      setModelPick: 'Pick a model…',
      setCustomTitle: 'Custom providers (OpenAI-compatible)',
      setCustomHint: 'Add an endpoint the Harness does not know. The key stays on the Host and is never sent back to the browser.',
      setAdd: 'Add provider',
      setName: 'Name',
      setBase: 'Base URL (…/v1)',
      setKey: 'API key',
      setKeyKeep: 'leave empty to keep the stored key',
      setModels: 'Models (comma separated)',
      setTest: 'Test',
      setTesting: 'Testing…',
      setTestOk: 'OK',
      setTestFail: 'Failed',
      setRemove: 'Remove',
      setHeadTitle: 'Custom headings',
      setHeadStandard: 'Standard headings (Level 2)',
      setHeadDeep: 'Deep headings (Level 3)',
      setHeadHint: 'One heading per line, used for that level. Empty restores the default list. Light does not use headings.',
      setGuardTitle: 'Guard rules',
      setGuardHint: 'Injected into the system prompt before the headings. Choose which levels use it.',
      setGuardStandard: 'Apply to Standard',
      setGuardDeep: 'Apply to Deep',
      setLogTitle: 'Enchant log',
      setLogToggle: 'Save every enchanted prompt',
      setLogHint: 'One record per enchant, monthly files. Long text keeps head, tail and a sha256. Counts flags and pendingFields.',
      setLogDir: 'Folder (empty = ~/.dsh/prompt-refiner/logs)',
      setBrowse: 'Choose folder…',
      setBrowseUp: 'Up one level',
      setBrowsePick: 'Use this folder',
      setBrowsePath: 'Path',
      setBrowseEmpty: 'No sub-folders here.',
      setBrowseError: 'Cannot open this folder',
      setOpenLog: 'Open log folder',
      setOpenLogFailed: 'Cannot open log folder',
      setKeyOptional: 'API key — optional (leave empty for local AI)',
      setKeyEnv: 'API key env var (optional; wins over the stored key)',
      setLogFormat: 'File type',
      setLogTitleField: 'Log title',
      setLogMax: 'Max characters per text',
      setSave: 'Save settings',
      setSaving: 'Saving…',
      setSaved: 'Saved',
      setUnsaved: 'Unsaved changes',
      setDiscard: 'Discard changes',
      cancelRequest: 'Stop',
      setError: 'Save failed',
      setLoadError: 'Settings are unavailable.',
    }

    const TH = {
      trigger: 'เขียน prompt ใหม่ (enchant)',
      settings: 'ตั้งค่าระดับและโมเดล',
      title: 'ตั้งค่าระดับและโมเดล',
      levels: 'ระดับความเข้ม',
      light: 'เก็บคำ',
      lightDesc: 'แก้ถ้อยคำให้ชัดขึ้น เนื้อหาเดิมไม่เพิ่ม',
      standard: 'มาตรฐาน',
      standardDesc: 'ห้าหัวข้อ: goal, context, scope, acceptance, report',
      deep: 'เข้ม',
      deepDesc: 'หัวข้อเดิม 10 ข้อ + หลักฐาน เฟส เจ้าของไฟล์',
      model: 'โมเดลที่ใช้',
      modelLoading: 'กำลังโหลดรายการโมเดล…',
      modelFailed: 'โหลดรายการโมเดลไม่ได้',
      empty: 'พิมพ์ prompt ก่อน',
      noModel: 'เลือกโมเดลก่อน',
      run: 'Enchant',
      confirm: 'ยืนยัน',
      busy: 'กำลัง enchant…',
      cancel: 'ยกเลิก',
      failed: 'คำขอ enchant ล้มเหลว',
      undo: 'ย้อนกลับ prompt เดิม',
      hint: 'ค่าที่เลือกจะใช้กับการ enchant ครั้งถัดไป — กดปุ่มไม้กายสิทธิ์เพื่อเริ่ม',
      setLoading: 'กำลังโหลดการตั้งค่า…',
      setTitle: 'Prompt refiner',
      setIntro: 'ค่าเริ่มต้นของปุ่มในช่องพิมพ์ — เก็บฝั่ง Host และใช้กับทุก session ของโปรไฟล์นี้',
      setModelTitle: 'โมเดลเริ่มต้น',
      setModelHint: 'ใช้เมื่อเปิด session ใหม่; ยังเปลี่ยนในแผงได้ตามปกติ',
      setModelPick: 'เลือกโมเดล…',
      setCustomTitle: 'ผู้ให้บริการที่เพิ่มเอง (OpenAI-compatible)',
      setCustomHint: 'เพิ่มปลายทางที่ Harness ยังไม่รู้จัก — คีย์เก็บฝั่ง Host และไม่ถูกส่งกลับมาเบราว์เซอร์',
      setAdd: 'เพิ่มผู้ให้บริการ',
      setName: 'ชื่อ',
      setBase: 'Base URL (…/v1)',
      setKey: 'API key',
      setKeyKeep: 'เว้นว่างเพื่อใช้คีย์เดิม',
      setModels: 'โมเดล (คั่นด้วยจุลภาค)',
      setTest: 'ทดสอบ',
      setTesting: 'กำลังทดสอบ…',
      setTestOk: 'ผ่าน',
      setTestFail: 'ไม่ผ่าน',
      setRemove: 'ลบ',
      setHeadTitle: 'หัวข้อกำหนดเอง',
      setHeadStandard: 'หัวข้อ Standard (Level 2)',
      setHeadDeep: 'หัวข้อ Deep (Level 3)',
      setHeadHint: 'หนึ่งบรรทัดต่อหนึ่งหัวข้อ ใช้กับระดับนั้น — ถ้าเว้นว่างจะกลับไปใช้ค่าเริ่มต้น (Light ไม่ใช้หัวข้อ)',
      setGuardTitle: 'Guard rules',
      setGuardHint: 'ฉีดใน system prompt ก่อนหัวข้อ — เลือกระดับที่จะใช้',
      setGuardStandard: 'ใช้กับ Standard',
      setGuardDeep: 'ใช้กับ Deep',
      setLogTitle: 'บันทึก log การ enchant',
      setLogToggle: 'บันทึกทุกครั้งที่ enchant',
      setLogHint: 'หนึ่งครั้งต่อหนึ่งระเบียน แยกไฟล์รายเดือน; ข้อความยาวจะเก็บหัว ท้าย และ sha256 พร้อมบันทึก flags และ pendingFields',
      setLogDir: 'โฟลเดอร์ (ว่าง = ~/.dsh/prompt-refiner/logs)',
      setBrowse: 'เลือกโฟลเดอร์…',
      setBrowseUp: 'ขึ้นหนึ่งระดับ',
      setBrowsePick: 'ใช้โฟลเดอร์นี้',
      setBrowsePath: 'พาธ',
      setBrowseEmpty: 'ไม่มีโฟลเดอร์ย่อย',
      setBrowseError: 'เปิดโฟลเดอร์นี้ไม่ได้',
      setOpenLog: 'เปิดโฟลเดอร์ log',
      setOpenLogFailed: 'เปิดโฟลเดอร์ log ไม่ได้',
      setKeyOptional: 'API key — ไม่บังคับ (local AI เว้นว่างได้)',
      setKeyEnv: 'ชื่อ env var ของ API key (ไม่บังคับ — ใช้แทนคีย์ที่เก็บไว้)',
      setLogFormat: 'ชนิดไฟล์',
      setLogTitleField: 'ชื่อหัวข้อใน log',
      setLogMax: 'จำนวนตัวอักษรสูงสุดต่อข้อความ',
      setSave: 'บันทึกการตั้งค่า',
      setSaving: 'กำลังบันทึก…',
      setSaved: 'บันทึกแล้ว',
      setUnsaved: 'มีการเปลี่ยนแปลงที่ยังไม่บันทึก',
      setDiscard: 'ทิ้งการเปลี่ยนแปลง',
      cancelRequest: 'หยุด',
      setError: 'บันทึกไม่สำเร็จ',
      setLoadError: 'โหลดการตั้งค่าไม่ได้',
    }

    const CSS = `
.dpe-anchor{position:relative;display:inline-flex;align-items:center;gap:4px}
.dpe-split{display:inline-flex;align-items:center;overflow:hidden;border-radius:999px;
  border:1px solid transparent;background:var(--dsw-specific-selector,var(--dsw-alias-bg-layer-2));
  transition:border-color .12s ease,box-shadow .12s ease}
.dpe-split:hover{border-color:var(--dsw-alias-border-l3);box-shadow:0 1px 3px rgba(0,0,0,.16)}
.dpe-main,.dpe-more{display:inline-flex;align-items:center;justify-content:center;height:28px;padding:0;
  border:none;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;
  transition:background-color .12s ease,color .12s ease}
.dpe-main{width:31px;border-radius:999px 0 0 999px}
.dpe-more{width:21px;border-radius:0 999px 999px 0;border-left:1px solid var(--dsw-alias-border-l2)}
.dpe-main:hover:not(:disabled),.dpe-more:hover:not(:disabled){
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent);
  color:var(--dsw-alias-label-primary)}
.dpe-main:active:not(:disabled),.dpe-more:active:not(:disabled){
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent)}
.dpe-main:disabled,.dpe-more:disabled{opacity:.5;cursor:default}
.dpe-main:focus-visible,.dpe-more:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.dpe-spin{animation:dpe-spin .9s linear infinite;transform-origin:center}
@keyframes dpe-spin{to{transform:rotate(360deg)}}
.dpe-undo{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 7px;border-radius:999px;
  border:1px solid var(--dsw-alias-border-l1);background:transparent;
  color:var(--dsw-alias-label-secondary);font-size:11px;cursor:pointer;
  transition:background-color .12s ease,color .12s ease,border-color .12s ease}
.dpe-undo:hover{background:var(--dsw-alias-interactive-bg-hover-solid);color:var(--dsw-alias-label-primary);
  border-color:var(--dsw-alias-border-l2)}
.dpe-panel{width:360px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow-y:auto;
  box-sizing:border-box;display:flex;flex-direction:column;gap:10px;
  padding:12px;border-radius:12px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-overlay);
  box-shadow:0 12px 32px rgba(0,0,0,.22);color:var(--dsw-alias-label-primary);font-size:12px;z-index:80}
.dpe-title{font-size:12px;font-weight:600}
.dpe-label{font-size:11px;color:var(--dsw-alias-label-secondary)}
.dpe-levels{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.dpe-level{display:flex;flex-direction:column;gap:2px;padding:6px 8px;border-radius:8px;text-align:left;cursor:pointer;
  border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:inherit;
  transition:background-color .12s ease,border-color .12s ease}
.dpe-level:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,var(--dsw-alias-bg-layer-1));border-color:var(--dsw-alias-border-l2)}
.dpe-level[data-active="true"]{border-color:var(--dsw-alias-brand-primary);box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary)}
.dpe-level-name{font-size:12px;font-weight:600}
.dpe-level-desc{font-size:10px;line-height:1.3;color:var(--dsw-alias-label-secondary)}
.dpe-select{width:100%;box-sizing:border-box;padding:6px 8px;border-radius:8px;font-size:12px;
  border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.dpe-select:hover{border-color:var(--dsw-alias-border-l2)}
.dpe-error{font-size:11px;line-height:1.35;color:var(--dsw-alias-state-error-primary)}
.dpe-footer{display:flex;align-items:center;gap:8px}
.dpe-hint{flex:1;font-size:10px;color:var(--dsw-alias-label-secondary)}
.dpe-run{padding:6px 12px;border-radius:8px;border:none;font-size:12px;font-weight:600;cursor:pointer;
  background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base)}
.dpe-run:hover:not(:disabled){opacity:.9}
.dpe-run:disabled{opacity:.5;cursor:default}
.dpe-cancel{padding:6px 10px;border-radius:8px;font-size:12px;cursor:pointer;
  border:1px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-secondary)}
.dpe-cancel:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);color:var(--dsw-alias-label-primary)}
`

    /** Wand glyph: the main action. */
    const WAND = h('svg', { viewBox: '0 0 16 16', width: 15, height: 15, 'aria-hidden': 'true' },
      h('path', { d: 'M9.4 1.6 10 3.4l1.8.6-1.8.6L9.4 6.4 8.8 4.6 7 4l1.8-.6z', fill: 'currentColor' }),
      h('path', { d: 'M3.2 8.4 3.9 10.4l2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z', fill: 'currentColor', opacity: '0.7' }),
      h('path', { d: 'M9.8 8.2 14 12.4l-1.4 1.4-4.2-4.2z', fill: 'currentColor' }))

    /** Caret glyph: opens the level and model panel. */
    const CARET = h('svg', { viewBox: '0 0 16 16', width: 10, height: 10, 'aria-hidden': 'true' },
      h('path', {
        d: 'M4 6.5 8 10.5 12 6.5', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }))

    /** Busy glyph shown in place of the wand. */
    const SPINNER = h('svg', { className: 'dpe-spin', viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': 'true' },
      h('circle', {
        cx: 8, cy: 8, r: 5.5, fill: 'none', stroke: 'currentColor', strokeWidth: 2,
        strokeDasharray: '22 12', strokeLinecap: 'round',
      }))

    /** Split control plus the optional panel. */
    function EnchantButton(props) {
      const {
        t, useInput, inputActions, loadModels, loadSettings, requestEnchant, preferences,
        subscribeSettingsSaved,
      } = props
      const draft = useInput((state) => state.draft)
      const phase = useInput((state) => state.phase)
      const [open, setOpen] = React.useState(false)
      const [level, setLevel] = React.useState(preferences.level)
      const [groups, setGroups] = React.useState(null)
      const [route, setRoute] = React.useState(preferences.route)
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState('')
      const [undo, setUndo] = React.useState(null)
      const [pos, setPos] = React.useState(null)
      const anchor = React.useRef(null)
      const panel = React.useRef(null)
      const abortRef = React.useRef(null)

      const locked = phase !== undefined && phase !== 'plain'

      const measure = React.useCallback(() => {
        const node = anchor.current
        if (node === null) return
        const rect = node.getBoundingClientRect()
        const width = Math.min(360, window.innerWidth - 24)
        setPos({
          left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
          bottom: window.innerHeight - rect.top + 8,
        })
      }, [])

      const reveal = () => {
        measure()
        setOpen(true)
      }

      React.useEffect(() => {
        if (!open) return
        const onDown = (event) => {
          if (panel.current !== null && panel.current.contains(event.target)) return
          if (anchor.current !== null && anchor.current.contains(event.target)) return
          setOpen(false)
        }
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          setOpen(false)
        }
        const onViewport = () => { setOpen(false) }
        document.addEventListener('mousedown', onDown, true)
        document.addEventListener('keydown', onKey, true)
        window.addEventListener('resize', onViewport)
        return () => {
          document.removeEventListener('mousedown', onDown, true)
          document.removeEventListener('keydown', onKey, true)
          window.removeEventListener('resize', onViewport)
        }
      }, [open])

      // Load the catalog and the Host defaults at mount, so the first click runs
      // with the configured model and the panel lists custom providers too.
      React.useEffect(() => {
        let cancelled = false
        Promise.all([
          Promise.resolve(loadModels()).catch(() => null),
          Promise.resolve(loadSettings()).catch(() => null),
        ]).then(([result, stored]) => {
          if (cancelled) return
          const catalogValue = result !== null && result !== undefined && result.ok === true ? result.value : null
          const groups = catalogValue !== null && Array.isArray(catalogValue.groups) ? catalogValue.groups : []
          setGroups(mergeGroups(groups, stored))
          const next = preferences.route ?? storedRoute(stored) ?? catalogValue?.default ?? null
          setRoute((current) => current ?? next)
        }).catch(() => { /* the panel reports an unavailable catalog when opened */ })
        return () => { cancelled = true }
      }, [])

      // Settings saved elsewhere in this page: drop the page-level override and
      // reload models/defaults so the next enchant and new sessions see it.
      React.useEffect(() => {
        if (typeof subscribeSettingsSaved !== 'function') return undefined
        let disposed = false
        let generation = 0
        const unsubscribe = subscribeSettingsSaved(() => {
          generation += 1
          const current = generation
          setLevel(preferences.level)
          setRoute(null)
          Promise.all([
            Promise.resolve(loadModels()).catch(() => null),
            Promise.resolve(loadSettings()).catch(() => null),
          ]).then(([result, stored]) => {
            if (disposed || current !== generation) return
            const catalogValue = result !== null && result !== undefined && result.ok === true ? result.value : null
            const groups = catalogValue !== null && Array.isArray(catalogValue.groups) ? catalogValue.groups : []
            setGroups(mergeGroups(groups, stored))
            setRoute(storedRoute(stored) ?? catalogValue?.default ?? null)
          }).catch(() => {})
        })
        return () => {
          disposed = true
          if (typeof unsubscribe === 'function') unsubscribe()
        }
      }, [])

      const chooseLevel = (value) => {
        preferences.level = value
        setLevel(value)
      }

      const chooseRoute = (value) => {
        preferences.route = value
        setRoute(value)
      }

      const execute = (text, previous, target) => {
        setBusy(true)
        setError('')
        const controller = new AbortController()
        abortRef.current = controller
        const custom = typeof target.provider === 'string' && target.provider.startsWith('custom:')
        Promise.resolve(requestEnchant({
          text,
          level,
          provider: custom ? 'custom' : target.provider,
          model: target.model,
          ...custom ? { customProviderId: target.provider.slice('custom:'.length) } : {},
        }, { signal: controller.signal }))
          .then((result) => {
            if (controller.signal.aborted) return
            const data = result === null || result === undefined ? null : result.data
            if (data === null || data === undefined || data.ok !== true) {
              const message = data !== null && data !== undefined && data.error !== undefined && typeof data.error.message === 'string'
                ? data.error.message
                : t('failed')
              setError(message)
              setBusy(false)
              abortRef.current = null
              reveal()
              return
            }
            inputActions.setDraft(data.text)
            setUndo({ text: previous })
            setBusy(false)
            abortRef.current = null
            if (typeof data.warning === 'string' && data.warning !== '') {
              setError(data.warning)
              reveal()
            } else {
              setError('')
              setOpen(false)
            }
          })
          .catch((failure) => {
            if (controller.signal.aborted || (failure !== null && failure !== undefined && failure.name === 'AbortError')) {
              setBusy(false)
              abortRef.current = null
              return
            }
            setError(failure instanceof Error ? failure.message : String(failure))
            setBusy(false)
            abortRef.current = null
            reveal()
          })
      }

      const cancelEnchant = () => {
        if (abortRef.current !== null) {
          abortRef.current.abort()
          abortRef.current = null
        }
        setBusy(false)
        setError('')
      }

      React.useEffect(() => () => {
        if (abortRef.current !== null) abortRef.current.abort()
      }, [])

      /** Resolve the route to use, loading the catalog and Host defaults when the first click wins the race. */
      const resolveRoute = async () => {
        if (route !== null && typeof route.provider === 'string' && typeof route.model === 'string') return route
        const stored = await Promise.resolve(loadSettings()).catch(() => null)
        try {
          const result = await loadModels()
          if (result !== null && result !== undefined && result.ok === true) {
            const catalog = result.value
            const groups = catalog !== null && Array.isArray(catalog.groups) ? catalog.groups : []
            setGroups(mergeGroups(groups, stored))
            const next = preferences.route ?? storedRoute(stored) ?? catalog?.default ?? null
            if (next !== null) {
              setRoute(next)
              return next
            }
          }
        } catch (_unavailable) {
          return storedRoute(stored)
        }
        return storedRoute(stored)
      }

      const runNow = async () => {
        if (busy || locked) return
        const previous = draft
        const text = typeof draft === 'string' ? draft.trim() : ''
        if (text === '') {
          setError(t('empty'))
          reveal()
          return
        }
        const target = await resolveRoute()
        if (target === null) {
          setError(t('noModel'))
          reveal()
          return
        }
        execute(text, previous, target)
      }

      /**
       * The panel only confirms a choice, it never runs the enchant: level and
       * model are applied to `preferences` the moment they are picked, so
       * confirming just closes the panel. The wand is the only place that
       * spends a model call.
       */
      const confirmSelection = () => {
        setError('')
        setOpen(false)
      }

      const levelBody = LEVELS.map((value) => h('button', {
        key: value,
        type: 'button',
        className: 'dpe-level',
        'data-active': level === value ? 'true' : 'false',
        disabled: busy,
        onClick: () => { chooseLevel(value) },
        'aria-pressed': level === value,
      },
      h('span', { className: 'dpe-level-name' }, t(value)),
      h('span', { className: 'dpe-level-desc' }, t(`${value}Desc`))))

      const modelBody = groups === null
        ? h('div', { className: 'dpe-label' }, t('modelLoading'))
        : h('select', {
          className: 'dpe-select',
          value: route === null ? '' : `${route.provider}\u0000${route.model}`,
          disabled: busy,
          onChange: (event) => {
            const parts = event.target.value.split('\u0000')
            if (parts.length !== 2) return
            chooseRoute({ provider: parts[0], model: parts[1] })
          },
        }, [
          ...groups.filter((group) => Array.isArray(group.models) && group.models.length > 0).map((group) => h('optgroup', {
            key: group.id, label: typeof group.name === 'string' ? group.name : group.id,
          }, group.models.map((model) => h('option', {
            key: `${group.id}/${model.id}`,
            value: `${group.id}\u0000${model.id}`,
          }, typeof model.name === 'string' ? model.name : model.id)))),
        ])

      const panelBody = h('div', {
        ref: panel,
        className: 'dpe-panel',
        role: 'dialog',
        'aria-label': t('title'),
        style: createPortal === undefined
          ? { position: 'absolute', left: 0, bottom: 32, width: 300 }
          : { position: 'fixed', left: pos === null ? 12 : pos.left, bottom: pos === null ? 100 : pos.bottom },
      },
      h('div', { className: 'dpe-title' }, t('title')),
      h('div', { className: 'dpe-label' }, t('levels')),
      h('div', { className: 'dpe-levels' }, levelBody),
      h('div', { className: 'dpe-label' }, t('model')),
      modelBody,
      error === '' ? null : h('div', { className: 'dpe-error', role: 'alert' }, error),
      h('div', { className: 'dpe-footer' },
        h('span', { className: 'dpe-hint' }, t('hint')),
        h('button', {
          type: 'button',
          className: 'dpe-cancel',
          onClick: () => { setOpen(false) },
        }, t('cancel')),
        h('button', {
          type: 'button',
          className: 'dpe-run',
          onClick: confirmSelection,
        }, t('confirm'))))

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('div', { className: 'dpe-anchor', ref: anchor },
          h('div', { className: 'dpe-split' },
            h('button', {
              type: 'button',
              className: 'dpe-main',
              title: t('trigger'),
              'aria-label': t('trigger'),
              disabled: locked || busy,
              onMouseDown: (event) => { event.preventDefault() },
              onClick: () => { void runNow() },
            }, busy ? SPINNER : WAND),
            h('button', {
              type: 'button',
              className: 'dpe-more',
              title: t('settings'),
              'aria-label': t('settings'),
              'aria-haspopup': 'dialog',
              'aria-expanded': open,
              disabled: busy,
              onMouseDown: (event) => { event.preventDefault() },
              onClick: () => {
                if (open) {
                  setOpen(false)
                  return
                }
                measure()
                setError('')
                setOpen(true)
              },
            }, CARET)),
          busy ? h('button', {
            type: 'button',
            className: 'dpe-cancel',
            title: t('cancelRequest'),
            onClick: cancelEnchant,
          }, t('cancelRequest')) : null,
          undo === null ? null : h('button', {
            type: 'button',
            className: 'dpe-undo',
            title: t('undo'),
            'aria-label': t('undo'),
            onMouseDown: (event) => { event.preventDefault() },
            onClick: () => {
              inputActions.setDraft(undo.text)
              setUndo(null)
            },
          }, '↩')),
        open
          ? (createPortal === undefined ? panelBody : createPortal(panelBody, document.body))
          : null)
    }

    /** Inline styles for the settings section: no extra stylesheet needed. */
    const SET = {
      wrap: { display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '780px' },
      h: { fontSize: '13px', fontWeight: 600, margin: '18px 0 2px' },
      hint: { fontSize: '11px', lineHeight: 1.45, color: 'var(--dsw-alias-label-secondary)' },
      field: { display: 'grid', gap: '4px', margin: '8px 0' },
      label: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' },
      input: {
        boxSizing: 'border-box', width: '100%', padding: '6px 8px', borderRadius: '8px', fontSize: '12px',
        border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)',
      },
      textarea: {
        boxSizing: 'border-box', width: '100%', minHeight: '96px', padding: '8px', borderRadius: '8px',
        fontSize: '12px', fontFamily: 'inherit', border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
      },
      row: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' },
      card: {
        border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '10px', padding: '10px',
        margin: '8px 0', display: 'grid', gap: '6px',
      },
      check: { display: 'flex', gap: '6px', alignItems: 'center', fontSize: '12px', marginTop: '6px' },
      button: {
        padding: '6px 12px', borderRadius: '8px', border: 'none', fontSize: '12px', fontWeight: 600,
        cursor: 'pointer', background: 'var(--dsw-alias-label-primary)', color: 'var(--dsw-alias-bg-base)',
      },
      ghost: {
        padding: '6px 10px', borderRadius: '8px', fontSize: '12px', cursor: 'pointer',
        border: '1px solid var(--dsw-alias-border-l1)', background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)',
      },
      status: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' },
      saveBar: {
        position: 'sticky', bottom: '0', zIndex: 5, display: 'flex', alignItems: 'center', gap: '8px',
        flexWrap: 'wrap', marginTop: '16px', padding: '10px 0',
        background: 'var(--dsw-alias-bg-layer-1)', borderTop: '1px solid var(--dsw-alias-border-l1)',
      },
    }

    /** Folder-picker modal styles. */
    const MODAL = {
      overlay: {
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', zIndex: 120,
        display: 'grid', placeItems: 'center', padding: '16px',
      },
      card: {
        width: 'min(560px, 100%)', maxHeight: '70vh', overflow: 'auto',
        background: 'var(--dsw-alias-bg-overlay)', border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: '12px', padding: '14px', display: 'grid', gap: '10px',
        boxShadow: '0 12px 32px rgba(0,0,0,.25)',
      },
      list: {
        display: 'grid', gap: '2px', maxHeight: '40vh', overflow: 'auto',
        border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '8px', padding: '4px',
      },
      item: {
        textAlign: 'left', padding: '6px 8px', borderRadius: '6px', border: 'none',
        background: 'transparent', color: 'var(--dsw-alias-label-primary)', fontSize: '12px', cursor: 'pointer',
      },
    }

    /** Settings section rendered inside the DSH Settings page. */
    function SettingsSection(props) {
      const {
        t, loadSettings, loadModels, saveSettings, testRoute, browseDirs, notifySettingsSaved, openLogFolder,
      } = props
      const [settings, setSettings] = React.useState(null)
      const [saved, setSaved] = React.useState(null)
      const [groups, setGroups] = React.useState([])
      const [status, setStatus] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [testing, setTesting] = React.useState({})
      const [browse, setBrowse] = React.useState(null)
      const [browseError, setBrowseError] = React.useState('')
      const [logMessage, setLogMessage] = React.useState('')

      React.useEffect(() => {
        let cancelled = false
        Promise.all([
          Promise.resolve(loadSettings()).catch(() => null),
          Promise.resolve(loadModels()).catch(() => null),
        ]).then(([stored, catalog]) => {
          if (cancelled) return
          if (stored !== null && stored !== undefined) {
            setSettings(stored)
            setSaved(stored)
          }
          else setStatus(t('setLoadError'))
          if (catalog !== null && catalog !== undefined && catalog.ok === true
            && catalog.value !== null && Array.isArray(catalog.value.groups)) {
            setGroups(catalog.value.groups)
          }
        })
        return () => { cancelled = true }
      }, [])

      const dirty = saved !== null && settings !== null && JSON.stringify(settings) !== JSON.stringify(saved)

      React.useEffect(() => {
        if (!dirty) return undefined
        const onBeforeUnload = (event) => {
          event.preventDefault()
          event.returnValue = ''
        }
        window.addEventListener('beforeunload', onBeforeUnload)
        return () => window.removeEventListener('beforeunload', onBeforeUnload)
      }, [dirty])

      if (settings === null) return h('div', { style: SET.hint }, status === '' ? t('setLoading') : status)

      const edit = (next) => {
        setStatus('')
        setSettings(next)
      }
      const patchModel = (value) => edit({ ...settings, model: { ...settings.model, ...value } })
      const patchHeadings = (level, value) => edit({
        ...settings,
        headings: { ...settings.headings, [level]: value },
      })
      const guardRules = settings.guardRules ?? { text: DEFAULT_GUARD_RULES, standard: true, deep: true }
      const patchGuardRules = (value) => edit({
        ...settings,
        guardRules: { ...guardRules, ...value },
      })
      const patchLogging = (value) => edit({ ...settings, logging: { ...settings.logging, ...value } })
      const patchProvider = (index, value) => {
        const list = settings.customProviders.slice()
        list[index] = { ...list[index], ...value }
        edit({ ...settings, customProviders: list })
      }
      const addProvider = () => edit({
        ...settings,
        customProviders: [...settings.customProviders, {
          id: `p${Date.now().toString(36)}`, name: '', baseURL: '', apiKey: '', hasKey: false, models: [],
        }],
      })
      const removeProvider = (index) => edit({
        ...settings,
        customProviders: settings.customProviders.filter((_, position) => position !== index),
      })

      const save = async () => {
        if (busy || !dirty) return
        setBusy(true)
        setStatus(t('setSaving'))
        try {
          const next = await saveSettings(settings)
          setSettings(next)
          setSaved(next)
          setStatus(t('setSaved'))
          if (typeof notifySettingsSaved === 'function') notifySettingsSaved()
        } catch (error) {
          setStatus(`${t('setError')}: ${error instanceof Error ? error.message : String(error)}`)
        } finally {
          setBusy(false)
        }
      }

      const discard = () => {
        if (saved === null) return
        setSettings(saved)
        setStatus('')
      }

      const runTest = async (provider) => {
        setTesting({ ...testing, [provider.id]: t('setTesting') })
        try {
          const result = await testRoute({
            provider: {
              id: provider.id,
              name: provider.name,
              baseURL: provider.baseURL,
              apiKey: provider.apiKey,
              apiKeyEnv: provider.apiKeyEnv ?? '',
              models: provider.models ?? [],
            },
            model: (provider.models ?? [])[0] ?? '',
          })
          const ok = result !== null && result !== undefined && result.data !== null
            && result.data !== undefined && result.data.ok === true
          const detail = ok
            ? String(result.data.sample ?? '')
            : String(result?.data?.error?.message ?? `HTTP ${result?.status ?? ''}`)
          setTesting({ ...testing, [provider.id]: `${ok ? t('setTestOk') : t('setTestFail')} · ${detail.slice(0, 120)}` })
        } catch (error) {
          setTesting({ ...testing, [provider.id]: `${t('setTestFail')} · ${error instanceof Error ? error.message : String(error)}` })
        }
      }

      const openBrowse = async (path) => {
        setBrowseError('')
        try {
          setBrowse(await browseDirs(path))
        } catch (error) {
          setBrowseError(`${t('setBrowseError')}: ${error instanceof Error ? error.message : String(error)}`)
        }
      }

      const chooseFolder = () => {
        if (browse !== null && typeof browse.path === 'string') patchLogging({ dir: browse.path })
        setBrowse(null)
        setBrowseError('')
      }

      const openLog = async () => {
        setLogMessage('')
        try {
          const data = await openLogFolder()
          if (data !== null && data !== undefined && typeof data.path === 'string') setLogMessage(data.path)
        } catch (error) {
          setLogMessage(`${t('setOpenLogFailed')}: ${error instanceof Error ? error.message : String(error)}`)
        }
      }

      const onModelChange = (event) => {
        const parts = event.target.value.split('\u0000')
        if (parts.length !== 3) return
        if (parts[0] === 'custom') patchModel({ mode: 'custom', customId: parts[1], model: parts[2], provider: '' })
        else patchModel({ mode: 'dsh', provider: parts[1], model: parts[2], customId: '' })
      }

      const modelOptions = []
      groups.forEach((group) => {
        if (!Array.isArray(group.models)) return
        modelOptions.push(h('optgroup', { key: `dsh-${group.id}`, label: String(group.name ?? group.id) },
          group.models.map(model => h('option', {
            key: `dsh-${group.id}-${model.id}`,
            value: `dsh\u0000${group.id}\u0000${model.id}`,
          }, String(model.name ?? model.id)))))
      })
      settings.customProviders.forEach((provider) => {
        modelOptions.push(h('optgroup', { key: `custom-${provider.id}`, label: `${provider.name || provider.id} (custom)` },
          (provider.models ?? []).map(id => h('option', {
            key: `custom-${provider.id}-${id}`,
            value: `custom\u0000${provider.id}\u0000${id}`,
          }, id))))
      })

      const modelValue = settings.model.mode === 'custom'
        ? `custom\u0000${settings.model.customId}\u0000${settings.model.model}`
        : `dsh\u0000${settings.model.provider}\u0000${settings.model.model}`
      const headingText = (level) => {
        const current = settings.headings?.[level]
        const fallback = level === 'standard' ? DEFAULT_STANDARD_HEADINGS : DEFAULT_DEEP_HEADINGS
        return (Array.isArray(current) && current.length > 0 ? current : fallback).join('\n')
      }

      return h('div', { style: SET.wrap },
        h('div', { style: { ...SET.h, marginTop: '0' } }, t('setTitle')),
        h('div', { style: SET.hint }, t('setIntro')),

        h('div', { style: SET.h }, t('setModelTitle')),
        h('div', { style: SET.field },
          h('label', { style: SET.label }, t('setModelTitle')),
          h('select', { style: SET.input, value: modelValue, disabled: busy, onChange: onModelChange },
            h('option', { value: '' }, t('setModelPick')),
            modelOptions)),
        h('div', { style: SET.hint }, t('setModelHint')),

        h('div', { style: SET.h }, t('setCustomTitle')),
        h('div', { style: SET.hint }, t('setCustomHint')),
        settings.customProviders.map((provider, index) => h('div', { key: provider.id, style: SET.card },
          h('div', { style: SET.row },
            h('input', {
              style: { ...SET.input, flex: '1 1 160px' },
              placeholder: t('setName'),
              value: provider.name,
              onChange: (event) => patchProvider(index, { name: event.target.value }),
            }),
            h('input', {
              style: { ...SET.input, flex: '2 1 220px' },
              placeholder: t('setBase'),
              value: provider.baseURL,
              onChange: (event) => patchProvider(index, { baseURL: event.target.value }),
            }),
            h('button', { type: 'button', style: SET.ghost, onClick: () => removeProvider(index) }, t('setRemove'))),
          h('input', {
            style: SET.input,
            type: 'password',
            placeholder: provider.hasKey === true || provider.apiKey !== '' ? t('setKeyKeep') : t('setKeyOptional'),
            value: provider.apiKey,
            onChange: (event) => patchProvider(index, { apiKey: event.target.value }),
          }),
          h('input', {
            style: SET.input,
            placeholder: t('setKeyEnv'),
            value: provider.apiKeyEnv ?? '',
            onChange: (event) => patchProvider(index, { apiKeyEnv: event.target.value }),
          }),
          h('input', {
            style: SET.input,
            placeholder: t('setModels'),
            value: (provider.models ?? []).join(', '),
            onChange: (event) => patchProvider(index, {
              models: event.target.value.split(',').map(item => item.trim()).filter(item => item !== ''),
            }),
          }),
          h('div', { style: SET.row },
            h('button', {
              type: 'button',
              style: SET.ghost,
              disabled: provider.baseURL === '' || testing[provider.id] === t('setTesting'),
              onClick: () => { void runTest(provider) },
            }, t('setTest')),
            testing[provider.id] === undefined ? null : h('span', { style: SET.status }, testing[provider.id])))),
        h('div', { style: SET.row, marginTop: '8px' },
          h('button', { type: 'button', style: SET.ghost, onClick: addProvider }, t('setAdd'))),

        h('div', { style: SET.h }, t('setHeadTitle')),
        h('div', { style: SET.field },
          h('label', { style: SET.label }, t('setHeadStandard')),
          h('textarea', {
            style: SET.textarea,
            value: headingText('standard'),
            placeholder: DEFAULT_STANDARD_HEADINGS.join('\n'),
            onChange: (event) => patchHeadings('standard', event.target.value.split('\n')),
          })),
        h('div', { style: SET.field },
          h('label', { style: SET.label }, t('setHeadDeep')),
          h('textarea', {
            style: SET.textarea,
            value: headingText('deep'),
            placeholder: DEFAULT_DEEP_HEADINGS.join('\n'),
            onChange: (event) => patchHeadings('deep', event.target.value.split('\n')),
          })),
        h('div', { style: SET.hint }, t('setHeadHint')),

        h('div', { style: SET.h }, t('setGuardTitle')),
        h('textarea', {
          style: SET.textarea,
          value: guardRules.text,
          placeholder: DEFAULT_GUARD_RULES,
          onChange: (event) => patchGuardRules({ text: event.target.value }),
        }),
        h('div', { style: SET.row, marginTop: '6px' },
          h('label', { style: SET.check },
            h('input', {
              type: 'checkbox',
              checked: guardRules.standard !== false,
              onChange: (event) => patchGuardRules({ standard: event.target.checked }),
            }),
            t('setGuardStandard')),
          h('label', { style: SET.check },
            h('input', {
              type: 'checkbox',
              checked: guardRules.deep !== false,
              onChange: (event) => patchGuardRules({ deep: event.target.checked }),
            }),
            t('setGuardDeep'))),
        h('div', { style: SET.hint }, t('setGuardHint')),

        h('div', { style: SET.h }, t('setLogTitle')),
        h('label', { style: SET.check },
          h('input', {
            type: 'checkbox',
            checked: settings.logging.enabled === true,
            onChange: (event) => patchLogging({ enabled: event.target.checked }),
          }),
          t('setLogToggle')),
        h('div', { style: SET.field },
          h('label', { style: SET.label }, t('setLogDir')),
          h('div', { style: SET.row },
            h('input', {
              style: { ...SET.input, flex: '1 1 320px' },
              value: settings.logging.dir,
              placeholder: '~/.dsh/prompt-refiner/logs',
              onChange: (event) => patchLogging({ dir: event.target.value }),
            }),
            h('button', {
              type: 'button',
              style: SET.ghost,
              onClick: () => { void openBrowse(settings.logging.dir === '' ? undefined : settings.logging.dir) },
            }, t('setBrowse')),
            h('button', {
              type: 'button',
              style: SET.ghost,
              onClick: () => { void openLog() },
            }, t('setOpenLog')))),
        logMessage === '' ? null : h('div', { style: SET.hint }, logMessage),
        h('div', { style: SET.row },
          h('div', { style: { ...SET.field, flex: '1 1 160px' } },
            h('label', { style: SET.label }, t('setLogFormat')),
            h('select', {
              style: SET.input,
              value: settings.logging.format,
              onChange: (event) => patchLogging({ format: event.target.value }),
            },
            h('option', { value: 'jsonl' }, 'JSONL (.jsonl)'),
            h('option', { value: 'md' }, 'Markdown (.md)'),
            h('option', { value: 'both' }, 'JSONL + Markdown'))),
          h('div', { style: { ...SET.field, flex: '1 1 160px' } },
            h('label', { style: SET.label }, t('setLogTitleField')),
            h('input', {
              style: SET.input,
              value: settings.logging.title,
              onChange: (event) => patchLogging({ title: event.target.value }),
            })),
          h('div', { style: { ...SET.field, flex: '0 1 150px' } },
            h('label', { style: SET.label }, t('setLogMax')),
            h('input', {
              style: SET.input,
              type: 'number',
              min: 1000,
              max: 200000,
              value: settings.logging.maxChars,
              onChange: (event) => patchLogging({ maxChars: Number(event.target.value) || 20000 }),
            }))),
        h('div', { style: SET.hint }, t('setLogHint')),

        browse === null && browseError === '' ? null : h('div', { style: MODAL.overlay },
          h('div', { style: MODAL.card },
            h('div', { style: { ...SET.h, marginTop: '0' } }, t('setBrowse')),
            h('div', { style: SET.row },
              h('input', {
                style: { ...SET.input, flex: '1 1 240px' },
                value: browse === null ? '' : browse.path,
                readOnly: true,
              }),
              browse !== null && browse.parent !== null && browse.parent !== undefined
                ? h('button', {
                  type: 'button',
                  style: SET.ghost,
                  onClick: () => { void openBrowse(browse.parent) },
                }, t('setBrowseUp'))
                : null),
            browseError === '' ? null : h('div', { style: { ...SET.hint, color: 'var(--dsw-alias-state-error-primary)' } }, browseError),
            h('div', { style: MODAL.list },
              browse === null || !Array.isArray(browse.dirs) || browse.dirs.length === 0
                ? h('div', { style: SET.hint }, t('setBrowseEmpty'))
                : browse.dirs.map(name => h('button', {
                  key: name,
                  type: 'button',
                  style: MODAL.item,
                  onClick: () => {
                    const base = browse.path.replace(/[\\/]+$/, '')
                    void openBrowse(`${base}\\${name}`)
                  },
                }, name))),
            h('div', { style: { ...SET.row, justifyContent: 'flex-end', marginTop: '4px' } },
              h('button', {
                type: 'button',
                style: SET.ghost,
                onClick: () => { setBrowse(null); setBrowseError('') },
              }, t('cancel')),
              h('button', {
                type: 'button',
                style: SET.button,
                disabled: browse === null,
                onClick: chooseFolder,
              }, t('setBrowsePick'))))),

        h('div', { style: SET.saveBar },
          h('button', {
            type: 'button',
            style: {
              ...SET.button,
              opacity: busy ? 0.65 : dirty ? 1 : 0.4,
              cursor: busy || !dirty ? 'not-allowed' : 'pointer',
            },
            disabled: busy || !dirty,
            onClick: save,
          },
            busy ? t('setSaving') : t('setSave')),
          h('button', {
            type: 'button',
            style: {
              ...SET.ghost,
              opacity: busy ? 0.65 : dirty ? 1 : 0.4,
              cursor: busy || !dirty ? 'not-allowed' : 'pointer',
            },
            disabled: busy || !dirty,
            onClick: discard,
          },
            t('setDiscard')),
          h('span', { style: SET.status },
            busy ? t('setSaving')
              : dirty ? (status.startsWith(t('setError')) ? status : t('setUnsaved'))
                : status)),
      )
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.session'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, 'en', EN), 'prompt-refiner: en')
        ctx.effect(() => ctx.locale.register(NS, 'th', TH), 'prompt-refiner: th')

        // Remembered across sessions in this page, shared by every composer mount.
        const preferences = { level: 'standard', route: null }
        let catalog = null
        const savedListeners = new Set()

        const notifySettingsSaved = () => {
          preferences.level = 'standard'
          preferences.route = null
          catalog = null
          for (const listener of savedListeners) {
            try { listener() } catch (_listenerFailure) { /* one stale composer must not block others */ }
          }
        }

        const subscribeSettingsSaved = (listener) => {
          savedListeners.add(listener)
          return () => { savedListeners.delete(listener) }
        }

        const loadModels = async () => {
          if (catalog !== null) return catalog
          // DSH 0.3 moved the catalog from remote.session.modelCatalog() to the
          // settings-controller namespace remote.models.catalog(); the value is
          // the same ModelCatalog shape. remote.models is looked up by name
          // (not injected) so the plugin still activates on DSH 0.2.x, which
          // has no remote.models service: remote.session exists in both.
          const models = ctx.get('remote.models')
          const result = models !== undefined && models !== null && typeof models.catalog === 'function'
            ? await models.catalog()
            : await ctx.remote.session.modelCatalog()
          if (result !== null && result !== undefined && result.ok === true) catalog = result
          return result
        }

        /** Read the Host-owned defaults. */
        const loadSettings = async () => {
          const response = await fetch(SETTINGS_ROUTE, { headers: CSRF })
          const data = await response.json().catch(() => null)
          if (data === null || data === undefined || data.ok !== true) throw new Error('settings-unavailable')
          return data.settings
        }

        /** Persist one settings document; the Host returns the sanitized view. */
        const saveSettings = async (next) => {
          const response = await fetch(SETTINGS_ROUTE, {
            method: 'PUT',
            headers: { 'content-type': 'application/json', ...CSRF },
            body: JSON.stringify(next),
          })
          const data = await response.json().catch(() => null)
          if (data === null || data === undefined || data.ok !== true) {
            throw new Error(String(data?.error?.message ?? `HTTP ${response.status}`))
          }
          return data.settings
        }

        /** Probe one provider/model without spending an enchant. */
        const testRoute = async (payload) => {
          const response = await fetch(TEST_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...CSRF },
            body: JSON.stringify(payload),
          })
          const data = await response.json().catch(() => null)
          return { status: response.status, data }
        }

        /** List one directory for the log folder picker. */
        const browseDirs = async (path) => {
          const query = path === undefined || path === null ? '' : `?path=${encodeURIComponent(path)}`
          const response = await fetch(`${BROWSE_ROUTE}${query}`, { headers: CSRF })
          const data = await response.json().catch(() => null)
          if (data === null || data === undefined || data.ok !== true) {
            throw new Error(String(data?.error?.message ?? `HTTP ${response.status}`))
          }
          return data
        }

        /** Open the saved log folder in the OS file manager. */
        const openLogFolder = async () => {
          const response = await fetch(OPEN_LOG_ROUTE, { method: 'POST', headers: CSRF })
          const data = await response.json().catch(() => null)
          if (data === null || data === undefined || data.ok !== true) {
            throw new Error(String(data?.error?.message ?? `HTTP ${response.status}`))
          }
          return data
        }

        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: 'prompt-refiner',
          order: 120,
          label: () => 'Prompt refiner',
        }, function PromptRefinerIcon({ size }) {
          const box = size ?? 16
          return h('svg', { viewBox: '0 0 16 16', width: box, height: box, 'aria-hidden': 'true' },
            h('path', { d: 'M9.4 1.6 10 3.4l1.8.6-1.8.6L9.4 6.4 8.8 4.6 7 4l1.8-.6z', fill: 'currentColor' }),
            h('path', { d: 'M3.2 8.4 3.9 10.4l2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z', fill: 'currentColor', opacity: '0.7' }),
            h('path', { d: 'M9.8 8.2 14 12.4l-1.4 1.4-4.2-4.2z', fill: 'currentColor' }))
        }))
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'prompt-refiner',
          order: 120,
          label: () => 'Prompt refiner',
          locale: NS,
          inject: () => ({ loadSettings, saveSettings, testRoute, loadModels, browseDirs, notifySettingsSaved, openLogFolder }),
        }, SettingsSection))

        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'prompt-refiner',
          order: 20,
          locale: NS,
          inject: (sessionId) => ({
            preferences,
            loadModels,
            loadSettings,
            subscribeSettingsSaved,
            requestEnchant: async (payload, options = {}) => {
              const response = await fetch(ROUTE, {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...CSRF },
                // The session id is the per-conversation routing key some providers require.
                body: JSON.stringify(sessionId === undefined ? payload : { ...payload, sessionId }),
                signal: options.signal,
              })
              let data = null
              try {
                data = await response.json()
              } catch (_notJson) {
                data = null
              }
              return { status: response.status, data }
            },
          }),
        }, EnchantButton))
      },
    }
  },
})
