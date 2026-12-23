# Suggestions

Ideas for Threads. Nothing here is a commitment, and what is built is marked ✅. Each idea has a number so it can be picked, dropped or discussed by number. Sizes are rough: **S** is a small change, **M** touches several parts, **L** is a feature of its own.

The first topic is **Start**. Add new topics below it.

## Start: open things from inside a thread

**Built so far:** terminals and Claude Code (F1, 1, 2 and 8). See [watchers.md](watchers.md#start-a-terminal-or-claude-code-from-a-thread). Browser tabs and apps are not built.

Without Start, a thread is linked to something that is already open. You pin a terminal tab, pin a browser tab, or link the app you were just in. Threads only knows what happened after that moment, and only for that one thing.

With Start, the thread opens the thing itself. It knows what was opened, which thread it belongs to, and everything it reports from its first second.

### How it would feel

1. Every thread gets a **▶ Start** button with three choices: **Terminal**, **Browser tab**, **App**.
2. You type a command, a URL or an app name, or pick a recent one. It opens and is already linked.
3. The thread lists everything it started, each with its own status and its own **↗**:

   ```
   ship the checkout fix                                 Waiting
     ▸ terminal   npm run dev             running 12 min      ↗
     ▸ terminal   claude                  needs you           ↗
     ▸ browser    PR #214                 CI failed           ↗
     ▸ app        Figma                   open                ↗
   ```

4. If something was closed, its **↗** becomes **▶** and opens it again.

It also works from the capture line: `ship the fix #start npm run dev`.

### What "complete cover" can mean

Coverage depends on what the operating system lets an app see.

| Started from a thread | What Threads can know | What it can't |
|---|---|---|
| **Terminal** | Every command with its exit code and duration, prompts waiting for input, errors, test results, silence, CPU and memory. Programs started inside it can be traced to the thread. | Commands run on another machine over SSH or inside a container, unless Threads is set up there too. |
| **Browser tab** | Everything the extension reports today (load, HTTP errors, CI, login walls, text), from the first load. Tabs opened from that tab can join the same thread. | Browsers without the extension. Safari and Firefox would need their own versions. |
| **App** | That it opened, that it quit, and its window title if Accessibility is granted. | What happens inside the app. If the app was already open, Threads can't tell which of its activity belongs to the thread. |

Terminal and browser can come close to full cover. For other apps, Start is mostly "open it, find it again, know when it closed", unless the app gets its own watcher.

### How each part could work

**One thread, many items.** ✅ A thread has a list of `items`, each with its type, how to open it, how to focus it, and its last status. A pinned tab stays the thread's own link, next to the items. The thread shows the most urgent state of its items.

**Terminal.** ✅ Threads asks iTerm2 or Terminal to open a tab and run a small script it wrote for that item. The script starts your normal shell with two additions:

- `THREADS_ID` in the environment. Every program started there inherits it, and the `threads` CLI and Claude Code hook send it along, so events reach the right thread without guessing from the tab.
- The shell hook, already loaded. No line in `~/.zshrc` needed for tabs started this way.

The first command goes through `threads run`, for the finer detectors (prompts, errors, tests). iTerm2 marks its AppleScript support as deprecated but still fixes it, and it is already what tab pinning uses ([iTerm2 docs](https://iterm2.com/3.4/documentation-scripting.html)).

**Browser tab.** The app sends the extension a new `open-tab` command over the channel that already carries `focus-tab`. The extension opens the tab, pins it to the thread, and only then loads the URL, so the first load is covered. Chrome reports which tab a new tab was opened from ([`onCreatedNavigationTarget`](https://developer.chrome.com/docs/extensions/reference/api/webNavigation)), so child tabs can follow. If the extension isn't connected, open the URL in the default browser and say that it isn't being watched.

**App.** Threads opens the app, or a file or project in it, and notes when it quits. This is the simplest part, with the least cover.

**Safety.** Only you can start things. The local API that watchers report to must never be able to launch a command, since the browser extension holds the same token. A command that comes from a shared or imported file is shown to you before its first run.

### Fix first

These are problems that Start runs into. Each is worth fixing even without Start.

| # | Problem | Size |
|---|---|---|
| F1 ✅ | **Reused terminal tabs mix threads up.** Threads are keyed by TTY (`shell:/dev/ttys003`), and macOS hands the same TTY to a later tab. The new tab's events then land on the old thread, under the old title. | S |
| F2 | **Two browsers share one command queue.** With the extension in both Chrome and Edge, "jump to tab" goes to whichever asked last, which may be the wrong browser. Each browser needs its own id. | S |
| F3 | **Pinned tabs don't survive a browser restart.** Pins are stored by tab id, and Chrome's tab ids only last for one session. Match by URL after a restart. | S |
| F4 | **`#url` does nothing.** It is saved on the thread but never opened or watched. Start is its natural home. | S |

### Ideas to improve Start

**Core**

| # | Idea | Size |
|---|---|---|
| 1 ✅ | **Several items per thread**, each with a status and a jump button. Everything below needs this. | M |
| 2 ✅ | **Start a terminal**, covered from its first command. | M |
| 3 | **Start a browser tab**, covered from its first load. | M |
| 4 | **Start an app, file or project** (for example, a folder in VS Code). | S |

**Wider cover**

| # | Idea | Size |
|---|---|---|
| 5 | **Follow child tabs.** A tab opened from a started tab joins the thread, with an easy way to remove it. | S |
| 6 | **Catch links opened from a terminal.** Set `BROWSER` in started terminals, so tools that respect it open pages in the thread. Programs that call macOS `open` directly would not be caught. | S |
| 7 | **One browser tab group per thread**, named after it, so the browser matches your list. | S |
| 8 ✅ | **Start an agent.** "Start Claude Code here with this prompt" as its own choice. | S |
| 9 | **More terminals**: Ghostty, WezTerm, Warp, VS Code's terminal, tmux, and Windows Terminal. | M |
| 10 | **Cover inside SSH and containers**, by sending events back through the SSH connection. | L |

**Less typing**

| # | Idea | Size |
|---|---|---|
| 11 | **Recipes.** Save a set such as "dev server, localhost:3000, VS Code" and start it all at once. | M |
| 12 | **Recipes in a repo.** A `.threads.json` that a team can share. Commands are shown before the first run. | M |
| 13 | **Recent starts**, offered per folder, so the usual command is one click. | S |
| 14 | **Guess the type.** A URL opens a browser tab, a known app name opens the app, anything else goes to a terminal. | S |

**Coming back later**

| # | Idea | Size |
|---|---|---|
| 15 | **Resume.** Reopen everything a parked thread had, next to its "where was I" note. Commands wait for a click and don't run again on their own. | M |
| 16 | **Close with the thread.** Marking a thread Done offers to close what it started. It always asks, and lists anything still running. | M |
| 17 | **Restart on failure**, for things like a dev server that crashed. Off unless you turn it on, with a limit on attempts. | S |
| 18 | **Time per thread**, from how long its items were in front. Kept on your machine. | M |

### Suggested order

1. ✅ **F1 and idea 1.** Not much to see, but everything else depends on them.
2. ✅ **Ideas 2 and 8.** Terminals and agents are where full cover is most reachable and where waiting costs the most.
3. **Ideas 3 and 5**, with F2, F3 and F4.
4. **Ideas 4 and 14**, which complete the ▶ Start menu.
5. **Ideas 11 and 15**, once single starts feel right.

### Open questions

1. Should Start open a new tab in the current terminal window, or a new window for each thread? Today it is a tab in iTerm2 and a window in Terminal.
2. When a thread has several items and one fails, should the whole thread turn to Waiting, or only that item? Today the whole thread does.
3. Should child tabs join on their own, or ask the first time?

## Other ideas

Nothing here yet. Add a heading for each new topic.
