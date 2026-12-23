# Watchers

Watchers report events to the Threads app over a local-only API (`127.0.0.1`, token-protected). Each event rings with a sound for its level, unless the thread muted that kind or quiet hours are on. A burst of events within 10s gives one bell. Clicking the notification jumps to the tab or app.

| Level | Sound (macOS) | Meaning |
|---|---|---|
| `needs-you` | Ping | Waiting for your input or attention |
| `failed` | Basso | Something broke |
| `done` | Glass | Finished OK |
| `changed` | Pop | Something changed you may want to see |
| `info` | none | Recorded on the thread, never rings |

## Terminal

Run any command through `threads watch`:

```bash
threads watch -- npm run build
threads watch --title "deploy prod" --match "deploy complete" --match '/ERROR \d+/' -- ./deploy.sh
threads watch --silence 60 --off errors -- ssh box 'tail -f app.log'
```

It keeps a real terminal (colors, prompts and progress bars work), and rings on:

| Detector | When |
|---|---|
| `exit` | Exit code and duration: ✓ on 0, ✗ on non-zero or a kill signal. Ctrl-C is not a failure. |
| `prompt` | Output stops on a question: passwords, sudo, SSH passphrases, `[y/N]`, "Continue?", agent approval prompts |
| `keywords` | Your `--match` text or `/regex/` |
| `errors` | "Error:", tracebacks, panics, segfaults, `npm ERR!`, BUILD FAILED, OOM (at most once a minute) |
| `tests` | Test summaries: "3 failed", `FAIL`, "test result: ok" |
| `silence` | No output for `--silence` seconds (default 300) |
| `progress` | A percentage that hasn't moved for 60s |
| `resources` | Process tree over 90% CPU for a minute, or over `--max-mem` MB |

### Shell hook: every long command in a pinned tab

```bash
# ~/.zshrc  (or bash: shell-init bash in ~/.bashrc)
eval "$(node /path/to/threads/cli/threads.js shell-init zsh)"
```

Then, in any terminal tab you care about, run `threads pin "api server"`. From then on, every command in that tab that runs 10s or more rings with its exit code and duration. Change the limit with `THREADS_MIN_SECONDS`. The hook also defines a `threads` shell function, so you don't need it on your PATH.

### Pin a terminal tab in one click

Click into an iTerm2 or Terminal tab, then click **📌 tab** in the strip, or **Pin current terminal tab** in the menu bar. Threads reads that tab's TTY, so the shell hook's events land on it, and **↗ iTerm tab** jumps back to that exact tab. macOS asks once for permission to let Threads control the terminal.

### Claude Code and other agents

```bash
threads install-claude-hooks
```

This adds `threads claude-hook` to `~/.claude/settings.json` for SessionStart, Notification, Stop and SessionEnd. It keeps your existing hooks and saves a backup next to the file. Each new Claude Code session then pins its terminal tab on its own (it finds the TTY through the process tree; Claude desktop sessions are keyed by session id instead). The tab rings **needs-you** when Claude asks for permission or input, and **done** when Claude finishes a turn.

Any script can do the same: `threads event --key mything --level failed --message "backup failed" --create`.

### Start a terminal or Claude Code from a thread

Expand a thread and choose **▶ Terminal** or **▶ Claude Code**. Give it a command (or a prompt) and a folder. On macOS it opens in iTerm2 or Terminal, whichever you used last; on Linux in `x-terminal-emulator` or `xterm`. Windows is not supported yet.

- The command runs through `threads run '<command>'`, so all the detectors above apply, and your aliases and pipes work. The tab stays open as a normal shell.
- The shell hook is on in that tab, even if it isn't in your `~/.zshrc` or `~/.bashrc`. Other shells get the first command only.
- Claude Code gets the Threads hooks for that session, even if you haven't run `install-claude-hooks`. If you start Claude with an alias, set it in ⚙ Settings. After the tab closes, `▶` resumes the same session.
- Everything started in the tab inherits `THREADS_ID` and `THREADS_ITEM`, so events from it reach the right thread. They don't carry over SSH or into containers.
- The thread shows its most urgent tab: one that needs you or failed makes it *Waiting*, otherwise a running one makes it *Running*.

Only the app can start things. Events sent to the API can't launch anything or change what an item runs.

## Browser (Chrome, Edge, Brave, Arc)

1. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked**, and pick the `extension/` folder.
2. In Threads, open ⚙ Settings and click **Copy** next to the pairing code. Paste it in the extension's options page.
3. On any tab, click the extension icon and choose **Pin tab**. You can add text to ring on when it appears or disappears.

| Detector | When |
|---|---|
| `load` | The page finished loading (if it took over 3s or the tab is in the background) |
| `http` | HTTP 4xx/5xx, or a DNS, connection or certificate failure |
| `navigation` | The tab went to another URL (the title changing is recorded only) |
| `audio` | Audio or video started or stopped |
| `downloads` | Any download over 10s finished, failed, or stalled for a minute |
| `text` | Text you chose appeared or disappeared ("In stock", "Processing…") |
| `login` | A login wall or "session expired" message showed up |
| `ci` | CI or a deploy turned green or red. A PR was approved, had changes requested, or got a new comment. |
| `change` | Page text changed while the tab was in the background |

## Rules

- **Mute a kind on one thread:** click 🔕 next to its last event.
- **Quiet hours and sounds:** ⚙ Settings. Events are still shown during quiet hours, just without sound.
- Settings are in `settings.json` in the app's data folder (macOS: `~/Library/Application Support/threads/`).

## API

`POST http://127.0.0.1:<port>/v1/events` with `Authorization: Bearer <token>`. The port and token are in `connection.json`, in the same folder.

```json
{ "key": "ci:my-repo", "title": "CI my-repo", "source": "my-script", "kind": "ci", "level": "failed",
  "message": "main is red", "create": true, "focus": { "app": { "name": "Google Chrome" } } }
```

`threadId` and `itemId` (from `THREADS_ID` and `THREADS_ITEM`) attach an event to a thread and one of its started tabs, whatever its `key`. `session` tells a terminal tab from a later one with the same TTY.

Optional `"state"` (`running`, `waiting`, `parked`, `done`) tells the thread what it is now. It applies while the thread is on *Auto*; once the user picks a state by hand, events still ring but no longer change it. Without `state`, a `needs-you` or `failed` event sets the thread to waiting.
