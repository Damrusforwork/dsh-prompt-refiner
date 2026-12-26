# dsh-prompt-refiner

A DeepSeek Harness plugin: a composer button that rewrites the draft into a stronger prompt at three levels, using a model you pick — with host-side defaults, OpenAI-compatible providers, and an optional local enchant log.

## Features

- **Split control in the composer** — the wand enchants at once with the remembered level/model; the caret opens the **Level and model** panel, whose button only confirms a choice.
- **Three levels** — Light (wording), Standard (five headings: Goal, Context, Scope / Deferred, Acceptance, Final report), Deep (the original ten headings plus evidence rules, phases, owners and acceptance).
- **Undo** — the previous draft stays in a chip until you press it or enchant again.
- **Stop** — an active enchant can be cancelled from the composer; the draft is not changed.
- **Settings page** (`Settings → Prompt refiner`) — default model, custom OpenAI-compatible providers with a **Test** button (test uses the unsaved draft values), separate Standard and Deep custom headings, Guard rules, and the enchant log.
- **Explicit Save** — edits show **Unsaved changes** and apply only after pressing **Save settings**; Save stays dimmed and disabled until something changes, and a sticky Save bar includes **Discard changes**.
- **Guard rules** — a five-rule textarea injected into the system prompt before the headings; checkboxes choose whether it applies to Standard and Deep. When active, Guard rules override the general no-preamble rule for the short understanding statement, questions or choices they ask for.
- **Optional enchant log** — one record per successful enchant, monthly JSONL/Markdown files, including `flags` and `pendingFields` counts (both count `[ระบุเพิ่มเติม]` and `[รอระบุเพิ่มเติม]`) for checking guard-rule effectiveness. A log write failure returns a warning with the successful text.
- **Settings safety** — a corrupt `settings.json` is reported instead of silently resetting to defaults; saving settings clears page-level route/level overrides and refreshes open composers.
- **Credential store** — custom-provider API keys are saved in the DSH credential store (`dsh-prompt-refiner/<id>` records), not in `settings.json`; legacy plaintext keys migrate on Save and `apiKeyEnv` is still supported.
- **Log folder** — Settings has an **Open log folder** button; the picker and log destination are limited to the home directory or workspace, with symlink/junction checks.
- **Safe saves** — settings writes are atomic (temp file + rename) with a backup when no legacy plaintext key is present; unsaved refresh/close is warned.
- **Security** — every route requires the `x-prompt-refiner: 1` header and refuses cross-origin requests; the folder picker and log destination refuse system directories; custom endpoints are http(s)-only and never echo raw response bodies.

## Compatibility

- Supports DeepSeek Harness **0.2.x** and **0.3.x**.
- On DSH 0.3.x the model catalog comes from `remote.models.catalog()`, looked up with
  `ctx.get('remote.models')`. Without it, `loadModels()` falls back to
  `remote.session.modelCatalog()` for DSH 0.2.x.
- The client `inject` list stays `remote.session` so the bundle activates on both versions.
- Covered by `_verify/prompt-refiner/test-client-030.mjs` for both catalog shapes.

## Install

Local folder (desktop app → Plugins → Add plugin, or `plugin_manager` `install_bundle` with the absolute folder path), then reload DSH.

Full guides: [`docs/install-en.html`](docs/install-en.html) · [`docs/install-th.html`](docs/install-th.html)
Manuals: [`docs/manual-en.html`](docs/manual-en.html) · [`docs/manual-th.html`](docs/manual-th.html)

## How it works

- **Host** (`index.js`) owns every model call: `POST /api/prompt-refiner` plus settings, test, and browse routes. Credentials never leave the Host.
- **Client** (`client.js`) registers into `conversation.input.left` and the Settings slot; it reads the draft with `useInput` and writes the result with `inputActions.setDraft`.

Settings live at `~/.dsh/prompt-refiner/settings.json` (editable by hand; the Host re-reads it on every request). The optional log writes monthly files under its `logs/` folder or a folder you pick.

## Limits

- Draft up to 24,000 characters; one request bounded at 180 seconds and a per-level output cap (1,400 / 4,000 / 9,000 tokens).
- One enchant per session every two seconds.

## License

MIT — see [LICENSE](LICENSE).
