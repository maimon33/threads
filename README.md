# threads

Always-visible working memory for your desktop. See [docs/SPEC.md](docs/SPEC.md).

![Threads: the strip in dark and light, with one thread expanded, and the collapsed bubble](docs/screenshots/hero.png)

Watch terminals, browser tabs and agents, and get a bell when they finish, fail or need you: [docs/watchers.md](docs/watchers.md). Adding a watcher is one file: [CONTRIBUTING.md](CONTRIBUTING.md). Ideas for what comes next: [docs/SUGGESTIONS.md](docs/SUGGESTIONS.md).

## Install

```bash
brew install maimon33/tap/threads     # macOS
```

```bash
curl -fsSL https://raw.githubusercontent.com/maimon33/threads/main/install.sh | bash     # Linux, or macOS from source
```

```powershell
irm https://raw.githubusercontent.com/maimon33/threads/main/install.ps1 | iex           # Windows
```

Details, options and uninstalling: [docs/INSTALL.md](docs/INSTALL.md).

For development: `npm install`, then `npm start` (tied to the terminal) or `npm run app` (detached).

- `Cmd/Ctrl+Shift+Space` anywhere, or 🔍 in the strip: type to find a thread, or type a new one and press Enter. Esc closes it; Esc again collapses the strip into a small always-on-top bubble (click it to reopen).
- Tags: `#pid 4242` rings when that process exits, `#idle 10` sets the idle limit in minutes.
- A new thread links to the app you were in. Window titles show if you grant Accessibility.
- Threads show only their name. Click a name to show its details (this also silences its 🔔 highlight); double-click it, or use ✎, to rename.
- **State** is a dropdown. On *Auto*, watchers set it (Claude Code, exit codes, downloads). Pick Running, Waiting, Parked or Done yourself and it stays that way (🔒) until you pick Auto again; watcher events still show and still ring, except on threads you marked Done.
- **Linked to** is separate: `↗` jumps to the terminal tab, browser tab or app; `📎` re-links to the app you were last in.
- **Start**: ▶ Terminal and ▶ Claude Code open a tab that belongs to the thread and is watched from its first command. A thread can hold several. `↗` goes to a tab; after it closes, `▶` opens it again. From the capture box: `ship the fix #start npm run dev`. See [docs/watchers.md](docs/watchers.md#start-a-terminal-or-claude-code-from-a-thread).
- **⏱ Still on it** resets the idle timer, so a thread you are quietly working on does not ring as idle.

<p><img src="docs/screenshots/strip-light-expanded.png" width="340" alt="An expanded thread: state dropdown, link, and actions"> <img src="docs/screenshots/settings-dark.png" width="340" alt="Settings window"></p>
- ⚙ in the strip (or Settings… in the menu bar, ⌘,) holds the options: shortcut, start at login (off by default), idle time, sounds, quiet hours, appearance (theme, accent color, opacity, text size, width, corner, bubble shape and size) and the browser pairing code.

MIT licensed. See [LICENSE](LICENSE).
