# AI_STATE

## Purpose
- Always-visible desktop "working memory": track running / waiting / parked / done threads, with a bell when something waits or goes idle.

## Stack
- Electron (Node, plain HTML/JS UI, no framework). Tauri was the original pick; Electron used because the dev Mac has no Rust toolchain.

## Key files
- `docs/SPEC.md` → product spec v0.1, guesses marked **(guess)**, open questions at the end
- `src/threads.js` → pure logic: capture parsing (`#pid`, `#url`, `#idle`), bell rules. Unit-tested.
- `src/main.js` → Electron main: tray, floating always-on-top strip, global hotkey `Cmd/Ctrl+Shift+Space`, JSON persistence, 15s bell loop
- `src/renderer.js` + `src/index.html` → strip UI; talks to main via `src/preload.js` (`window.threads`)
- `src/frontApp.js` → macOS front-app detection (`lsappinfo`, window title via System Events if Accessibility granted) and jump-back (`open`)
- `src/events.js` → event → thread rules: levels, create-on-key, mute per kind, 10s burst grouping, quiet hours. Pure, tested.
- `src/server.js` → local HTTP API (127.0.0.1:47321+, bearer token) for watchers; long-poll `/v1/commands` for the extension. No Electron imports.
- `src/connection.js` → `connection.json` {port, token} location shared by app and CLI (`THREADS_HOME` overrides)
- `cli/threads.js` → `threads` CLI: watch (via `script` for a real TTY), event, pin, shell-init, pair
- `cli/detectors/*.js` → terminal detector plugins; `cli/runner.js` feeds them
- `extension/` → Chrome MV3 extension; `detectors/` (background) and `content/detectors/` (in-page) plugins
- `src/terminalTabs.js` → macOS AppleScript for iTerm2/Terminal: read the front tab's TTY, focus a tab by TTY
- `install.sh` / `install.ps1` → source installers (clone or use own checkout, npm ci, `threads` on PATH, launcher, opt-in shell/Claude hooks, `--uninstall`)
- `scripts/screenshots.js` → regenerates `docs/screenshots/*.png` (README images) offscreen from the real renderer with demo data
- `package.json` `build` + `build/` → electron-builder config for the Mac app (universal dmg + pkg), icon, entitlements, pkg postinstall, Homebrew templates (`build/formula.rb` for unsigned builds, `build/cask.rb` for signed)
- `build/threads` → `threads` command inside the Mac app; runs the CLI in Electron's Node mode, so users need no Node
- `.github/workflows/release.yml` + `docs/RELEASING.md` → release on a `v*` tag: an unsigned zip for the Homebrew formula, or a signed dmg and pkg once the Apple secrets exist
- `docs/INSTALL.md` → install guide and platform notes
- `docs/SUGGESTIONS.md` → numbered ideas, starting with Start (open terminals, tabs and apps from a thread); built ones marked ✅
- `src/items.js` → a thread's started terminals/agents and how their states combine. Pure, tested.
- `src/start.js` → writes the launcher script, zsh/bash startup files and Claude settings for a started tab (`<userData>/start/`)
- `src/shellHooks.js` → shell hook and Claude hook definitions shared by app and CLI; runs the CLI with Electron when there is no Node
- `src/ttySession.js` → tells a tab from a later one on the same TTY; checks which started tabs are alive
- `src/settings.html` + `src/settings.js` → Settings window (general, sounds/quiet hours, appearance, pairing); `src/accelerator.js` shared shortcut helpers
- `assets/trayTemplate*.png` → generated monochrome tray icon

## Conventions
- Data: `<userData>/threads.json` (macOS: `~/Library/Application Support/threads/threads.json`)
- List order = priority. A thread rings once (`rungAt`), and any user action on it clears the ring.
- Keep the UI framework-free so it can move to Tauri later.

## Current initiatives
- v0.1 prototype done. Next per spec: window/browser pins, calendar, task-app sync (Todoist?), focus mode, daily snapshot.

## Session Log
### 2026-12-20 — Spec and v0.1 prototype
- Wrote `docs/SPEC.md` and Electron prototype (tray, strip, hotkey capture, states, idle/waiting/pid bell).
- Open: confirm "Taskdriver" = Todoist; default idle limit 25 min; strip shape.

### 2026-12-20 — Bubble, shortcut choice, app links
- Strip collapses to an always-on-top bubble; window not closable (destroyed on quit); dock icon kept.
- Capture shortcut chosen from tray menu, falls back if registration fails, saved in `<userData>/settings.json`.
- `app.focus({steal:true})` on show: without it the strip appeared but keystrokes went to the previous app.
- Threads store `app {name,bundle,window}`; last external app polled every 2s. macOS only.
- Shortcut is recordable from the strip's ⌨ button (renderer maps KeyboardEvent → Electron accelerator); global shortcuts are unregistered while recording.

### 2026-12-20 — Pluggable watchers
- Terminal CLI + shell hooks + Claude Code hook + browser extension report to the app's local API.
- Thread fields added: `key`, `source`, `events[]`, `level`, `focus`, `mute[]`. Settings now hold `token` and `quietHours`.
- Extension not yet tested in a real browser (Chrome stable can't load extensions from automation).
- License: MIT.

### 2026-12-20 — MIT license, opt-in start at login
- `src/loginItem.js`: packaged/Windows use Electron login items; a dev checkout on macOS/Linux writes a LaunchAgent / autostart .desktop only when the user opts in.
- The strip offers it once (`settings.loginOffered`); the tray has a checkbox. Off by default.

### 2026-12-20 — One-click tab pinning, Claude Code auto-pin
- `threads claude-hook` (+ `install-claude-hooks`, installed in Assi's ~/.claude/settings.json next to their own iTerm2 `cc-status` hook). Thread key `shell:<tty>` found via the ancestor process, so the shell hook and Claude share one thread per tab.
- Strip 📌 button / tray item pins the last-front iTerm2/Terminal tab; jump focuses that tab by TTY.
- Shortcut not firing in Claude: undiagnosed. Each fire is now logged to `<userData>/hotkey.log` with the front app.

### 2026-12-20 — Installers and tooltips
- install.sh tested on macOS (sandboxed HOME) and Debian 12 in Docker (install, CLI, bash hook, uninstall). install.ps1 only parse-checked (no Windows machine).
- Every button has a hover title.
- Next: packaged builds (electron-builder) so users don't need Node; the repo must be pushed before the curl/irm one-liners work.

### 2026-12-21 — Settings window and appearance
- All options moved from the tray into a Settings window (⚙ in the strip, tray "Settings…"). Tray keeps quick actions only.
- `settings.appearance` {theme, accent, opacity, fontSize, width, position, bubbleShape, bubbleSize}; applied via nativeTheme, win.setOpacity, CSS vars, and corner snapping (`placeStrip`).
- Also `settings.sound`, `settings.idleMin` (default idle for new threads).

### 2026-12-21 — Thread states: Auto vs manual; detail view redesign; README screenshots
- Events may carry `state`; `t.autoState` keeps the watcher's latest, `t.stateLocked` is set when the user picks a state by hand (dropdown, "Auto" unlocks). Manual Done mutes bells for that thread.
- `rungAt` (red highlight) is set only by needs-you/failed and cleared by running/done events or by clicking the name (`seen`). `load()` clears it on done/changed threads (fixes stale "still pending" threads).
- Claude hooks now send UserPromptSubmit and PostToolUse (running, info, no create) so a thread leaves "waiting" when work resumes.
- Detail view: State dropdown, Linked to (↗/📎), "⏱ Still on it" (was "touch": resets idle timer).
- `scripts/screenshots.js` (+ `demo-preload.js`, `hero.html`) renders `docs/screenshots/*.png` from the real UI with demo data: `./node_modules/.bin/electron scripts/screenshots.js`.


### 2026-12-23 — Start: terminals and Claude Code
- `t.items[]` + `THREADS_ID`/`THREADS_ITEM` env. Events carry `threadId`/`itemId` (win over `key`) and `session` (TTY session leader, so a reused TTY no longer hits the old thread).
- zsh: own ZDOTDIR with one `.zshenv` that hands ZDOTDIR back; the command is typed at the first prompt via `zle-line-init` (running it in precmd breaks powerlevel10k instant prompt). bash: `--init-file` + PROMPT_COMMAND.
- API events must never set an item's command/cwd/type (tested).
- Fixed: `startServer` reported the first port even when it was taken.

### 2026-12-23 — Mac app packaging
- electron-builder makes a universal dmg and pkg. Outside the App Store: Developer ID + notarization. No signed build exists yet; it needs the Apple secrets in `docs/RELEASING.md`.
- `build.productName` is "Threads", but the top-level `name` must stay `threads` (no top-level `productName`): Electron derives the userData folder from it, and the CLI looks there.
- Hardened runtime needs the `apple-events` entitlement and `NSAppleEventsUsageDescription`, or tab pinning and focusing stop working.
- `THREADS_BIN` (set by `build/threads`) is what the shell and Claude hooks call in the packaged app.
- Follow-up: after the first signed release, add the cask to `maimon33/homebrew-tap` and switch README, INSTALL.md and maimons.dev/threads.html to it.

### 2026-12-24 — Homebrew without Apple signing
- Assi put Apple signing off until later. Until then Homebrew uses a formula, because a cask quarantines the app and macOS blocks it. dmg and pkg wait for signing.
- The formula keeps the zip packed until `post_install_steps`: Homebrew rewrites library ids in the keg and fails on Electron's framework.
- The app lives in Homebrew's folder, not /Applications. Start at login after `brew upgrade` is untested there.

### 2026-12-24 — v0.1.0 released through Homebrew
- `brew install maimon33/tap/threads` works; README and INSTALL.md lead with it on macOS. The formula is `Formula/threads.rb` in `maimon33/homebrew-tap`.
- `dist:unsigned` sets `mac.notarize=false`: the App Store Connect key secrets exist but the certificates don't, and electron-builder notarizes whenever the key variables are set.
- maimons.dev/threads.html still shows the old install command.

### 2026-12-25 — Prebuilt Homebrew bottle
- Without a bottle, Homebrew treats the formula as a source build and needs a working compiler. That failed on Intel Homebrew running on Apple silicon with macOS 27.
- One `all` bottle covers every macOS version and chip, because the app is universal. The release workflow builds and uploads it.
