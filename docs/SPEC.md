# Threads — spec (v0.1)

A small always-visible desktop app (macOS, Windows, Linux) that holds your **working memory**: everything you have "in flight" while you work, so you can drop it from your head.

Items marked **(guess)** are assumptions to confirm.

## Problem

While working you juggle a build in one terminal, an AI agent in another, a PR waiting on review, a reply you expect on Slack, and a half-formed thought. Each one costs attention to remember, and it's easy to miss when one of them finishes or stalls.

## Core concept: the thread

Every item is a **thread**:

| Field | Meaning |
|---|---|
| title | One line, e.g. "check why prod deploy is slow" |
| state | `running` · `waiting` · `parked` · `done` |
| priority | Order in the list (top = most important) |
| note | "Where was I?" line, written when parking, shown when resuming |
| pin (optional) | Something real the thread is tied to: a process, a window, a URL |
| idle limit | Minutes a `running` thread may go untouched before the bell (default 25) **(guess)** |

States:
- **running**: I'm actively on it.
- **waiting**: blocked on someone/something (a command, a reviewer, a reply).
- **parked**: deliberately set aside; carries a "where was I" note.
- **done**: finished; hidden after the end of the day.

## The bell

The app rings (sound + system notification) when:
1. A pinned thing changes: a watched process exits, or a watched page changes.
2. A `running` thread goes idle past its limit ("you've been away from this for 25 min").
3. A `waiting` thread has waited past its limit ("still waiting on X — nudge them?") **(guess: same limit as idle)**.

The tray icon also shows a count of threads that need attention.

## Always visible

- **Tray / menu bar item**: top 3 priorities, attention count, click to open.
- **Floating strip**: small always-on-top window with the full list. Can be hidden.
- **Focus mode**: show only the current running thread **(later)**.

## Capture

- **Global hotkey** (`Cmd/Ctrl+Shift+Space`) opens the strip with the input focused. Type a line, press Enter, done. No window switching.
- Inline syntax **(guess)**: `deploy staging #pid 4242` pins process 4242; `#url https://…` pins a page; `#idle 10` sets the idle limit.

## Pinning real things

| Pin | v0.1 prototype | Later |
|---|---|---|
| Process (terminal command, agent, build) | Watch a PID; bell when it exits | Detect "output stopped changing" / prompt waiting for input via a shell hook (`threads watch -- <cmd>`) |
| App / window | — | Store window title + one-click focus back |
| Browser tab | — | Extension that pins a tab and flags changes |

## Integrations (later)

- **Task app**: two-way sync of the priority list, so done here is done there. The request said "Taskdriver"; we assume **Todoist** **(guess, confirm)**.
- **Google Calendar**: next-meeting countdown in the strip; auto-park running threads 2 minutes before a meeting starts.

## Persistence

- Threads saved locally as JSON in the app's user-data folder.
- End-of-day snapshot of open threads, restored next morning **(later)**.

## Tech

- Requested: Tauri. The Mac this was built on has no Rust toolchain, so **v0.1 uses Electron** (Node already installed; same web UI, tray, global shortcuts and notifications on all three OSes). The UI is plain HTML/JS so it can move to Tauri later with little change.

## v0.1 prototype scope

- [x] Tray with top 3 and attention count
- [x] Always-on-top floating strip with the list
- [x] Global quick-capture hotkey
- [x] Four states, reorder by priority, "where was I" note on park
- [x] Bell on idle `running`, overdue `waiting`, and exited pinned PID
- [x] Local JSON persistence
- [ ] Window/browser pins, calendar, task sync, focus mode, daily snapshot

## Open questions

1. "Taskdriver": is that Todoist, or a different app?
2. Default idle limit: is 25 minutes right?
3. Should the strip be a vertical sidebar or a thin horizontal bar at the top of the screen?
