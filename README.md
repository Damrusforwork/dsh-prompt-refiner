# dsh-prompt-refiner · Prompt refiner (v0.2.8)

**A DeepSeek Harness plugin that turns a rough composer draft into a stronger prompt in one click.**

Three levels — Light, Standard, and Deep — with a model you choose, per-level headings, Guard rules, and optional local enchant logging.

[English](README.md) · [ไทย](README_TH.md)

> This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

---

## 🔗 Visual demo

### Composer control

The split control sits in the composer toolbar. Press the wand to enchant immediately, or the caret to open **Level and model**.

![Composer toolbar with the dsh-prompt-refiner wand and caret](docs/images/composer-control.png)

### Level and model

Choose **Light**, **Standard**, or **Deep**, pick a model, then press **Confirm**. Confirm only closes the panel; the enchant runs when you press the wand.

<p align="center">
  <img src="docs/images/level-model-panel.png" alt="Level and model panel with Light, Standard and Deep options and a model picker" width="380" />
</p>

### Settings overview

Open **Settings → Prompt refiner**. Pick the default model, add OpenAI-compatible providers, then edit the Standard and Deep headings below.

<p align="center">
  <img src="docs/images/settings-overview.png" alt="Prompt refiner settings showing Default model, Custom providers and Custom headings" width="720" />
</p>

### Custom headings and Guard rules

Each level has its own editable headings. Guard rules are injected before the headings in the system prompt; checkboxes choose whether they apply to Standard and Deep.

<p align="center">
  <img src="docs/images/settings-headings-guard.png" alt="Deep headings and the five default Guard rules with Apply to Standard and Apply to Deep checkboxes" width="720" />
</p>

### Enchant log

Enable logging, choose a folder (or **Open log folder**), and select JSONL, Markdown, or both. The sticky Save bar stays visible at the bottom.

<p align="center">
  <img src="docs/images/settings-log.png" alt="Enchant log settings with folder picker, Open log folder, file type, log title, max characters and Save and Discard controls" width="720" />
</p>

## Features

- **Three levels** — Light (wording), Standard (five concise headings: Goal, Context, Scope / Deferred, Acceptance, Final report), Deep (the original ten headings plus evidence rules, phases, owners and acceptance).
- **Custom headings per level** — Standard and Deep each have their own textarea. Defaults appear as real, editable values; an empty list restores that level's default. Light does not use headings.
- **Guard rules** — a five-rule textarea injected into the system prompt before the headings. Checkboxes choose whether it applies to Standard and Deep. When active, Guard rules override the general no-preamble rule for the short understanding statement, questions or choices they ask for.
- **Explicit Save** — edits show **Unsaved changes** and apply only after pressing **Save settings**. Save is dimmed and disabled until something changes; the sticky bar also has **Discard changes**.
- **Undo and Stop** — Undo restores the previous draft; Stop cancels an active enchant request without changing the draft.
- **OpenAI-compatible providers** — add a name, base URL, API key, API-key env var, and model ids, with a **Test** button. Test uses the unsaved draft values, so a new provider can be tested before Save.
- **Credential store** — custom-provider API keys are stored in the DSH credential store (`dsh-prompt-refiner/<id>` records), not in `settings.json`. Legacy plaintext keys migrate on Save; `apiKeyEnv` remains supported, and local providers can leave the key empty.
- **Optional enchant log** — one record per successful enchant in monthly JSONL/Markdown files. Each record includes `flags` and `pendingFields` counts for `[[NEEDS_INFO]]` plus the legacy Thai markers `[ระบุเพิ่มเติม]` and `[รอระบุเพิ่มเติม]`. A log write failure returns a warning with the successful text.
- **Settings safety** — settings saves are atomic (temp file then rename) with a backup when no legacy plaintext key is present; a corrupt `settings.json` is reported instead of silently resetting. Refreshing or closing the page with unsaved changes shows a warning.
- **Security** — every route requires the `x-prompt-refiner: 1` header and refuses cross-origin requests. The folder picker and log destination are limited to the home directory or workspace (with symlink/junction checks); custom endpoints are http(s)-only and never echo raw response bodies.

## Guard rules — English version

The plugin's built-in Guard rules text is **Thai** (five rules, shown in the screenshot above). The English rules below are an optional translation for users who want to replace the Thai wording with English. Rule 3 uses the language-neutral marker `[[NEEDS_INFO]]`, so log counters do not depend on the language of the rest of the rule.

```text
1. Do not guess, do not invent information, and do not change my original intent under any circumstances.
2. Move only information that is present in the source text into each section; use my own words as much as possible.
3. When a section has no information, write "[[NEEDS_INFO]]" or ask me a brief question instead of making something up.
4. If something can be interpreted in more than one way, list the options so I can choose.
5. Before returning the full version, write "My understanding" in 1–2 sentences so I can check your interpretation.
```

### Replace the Thai defaults

1. Open **Settings → Prompt refiner**.
2. Find **Guard rules**, select and delete the five Thai lines, then paste the English five-rule block above.
3. Keep **Apply to Standard** and/or **Apply to Deep** checked for the levels where the rules should run.
4. Press **Save settings**.

> **Log counters and the marker:** the optional enchant log counts `[[NEEDS_INFO]]` in model output for `flags` and `pendingFields`. For backward compatibility it also counts the legacy Thai markers `[ระบุเพิ่มเติม]` and `[รอระบุเพิ่มเติม]`. Keep `[[NEEDS_INFO]]` in rule 3 so the counters recognize missing-information fields; if you replace it with another marker, the prompt still works but the counters will not count that marker.

## Quick start

1. Install the plugin from GitHub or its local folder (see **Install** below) and reload DeepSeek Harness.
2. Open **Settings → Prompt refiner** to choose your default model, providers, headings, Guard rules and log preferences, then press **Save settings**.
3. Type a draft in the composer. Press the **wand** to enchant, the **caret** to choose a level/model, or **↩ / Stop** to undo or cancel.
4. Optionally inspect the enchant log under **Settings → Prompt refiner → Enchant log**.

## Compatibility

- Supports DeepSeek Harness **0.2.x** and **0.3.x**.
- On DSH 0.3.x the model catalog comes from `remote.models.catalog()`, looked up with `ctx.get('remote.models')`. Without it, `loadModels()` falls back to `remote.session.modelCatalog()` for DSH 0.2.x.
- The client `inject` list stays `remote.session` so the bundle activates on both versions.
- Covered by `_verify/prompt-refiner/test-client-030.mjs` for both catalog shapes.

## Install

No npm package is published for this repository; install it from the GitHub source or from a local folder.

### Install from GitHub

```bash
dsh plugin --profile web add github:Damrusforwork/dsh-prompt-refiner
```

Replace `web` with your DSH profile name if needed (for example `desktop`), then reload DSH.

### Install from a local folder

Desktop app → Plugins → Add plugin, or `plugin_manager` `install_bundle` with the absolute folder path, then reload DSH.

Full guides: [`docs/install-en.html`](docs/install-en.html) · [`docs/install-th.html`](docs/install-th.html)  
Manuals: [`docs/manual-en.html`](docs/manual-en.html) · [`docs/manual-th.html`](docs/manual-th.html)

## Permissions & external services

- **Network** — The Host sends your draft and the system prompt only to the model provider you select: the built-in DSH model, or a custom OpenAI-compatible endpoint you configure. Custom endpoints must use http(s). The plugin itself does not add telemetry, analytics, or other third-party calls.
- **Credentials** — Custom-provider API keys are stored in the DSH credential store (`dsh-prompt-refiner/<id>` records) or read from the environment variable named by `apiKeyEnv`. Keys are never written to `settings.json`, returned to the browser, or sent anywhere except the configured provider. Local providers can leave the API key empty; legacy plaintext keys migrate to the credential store on Save.
- **Filesystem** — The Host reads and writes only its own data under `~/.dsh/prompt-refiner/` (`settings.json`, `settings.json.bak`, and logs) plus the log folder you explicitly choose. The folder picker and log destination are restricted to your home directory or workspace, with symlink/junction checks, and the picker reads directory names only. The plugin does not request admin or system-wide access.
- **Draft access** — The Client reads the composer draft and, after enchant, replaces it via the DSH composer action. The previous draft stays in the composer's Undo chip; Stop does not alter the draft.
- **Logging (opt-in)** — Disabled by default. When enabled, logs include the before/after draft text (truncated at `maxChars`), provider/model metadata, and Guard counts. Logs may contain secrets — keep the log folder out of git and enable logging only when needed.
- **Browser / API security** — Requests go only to same-origin Host routes, require the `x-prompt-refiner: 1` CSRF header, reject cross-origin requests, and are rate-limited to one enchant per session every two seconds. Raw provider response bodies are never echoed back.

## How it works

- **Host** (`index.js`) owns every model call: `POST /api/prompt-refiner` plus settings, test, browse, and open-log routes. Credentials never leave the Host.
- **Client** (`client.js`) registers into `conversation.input.left` and the Settings slot; it reads the draft with `useInput` and writes the result with `inputActions.setDraft`.

Settings live at `~/.dsh/prompt-refiner/settings.json` (editable by hand; the Host re-reads it on every request). The optional log writes monthly files under its `logs/` folder or a folder you choose.

## Limits

- Draft up to 24,000 characters; one request bounded at 180 seconds and a per-level output cap (1,400 / 4,000 / 9,000 tokens).
- One enchant per session every two seconds.

## License

MIT — see [LICENSE](LICENSE).
