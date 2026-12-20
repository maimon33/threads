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
