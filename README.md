# threads

Always-visible working memory for your desktop. See [docs/SPEC.md](docs/SPEC.md).

Watch terminals, browser tabs and agents, and get a bell when they finish, fail or need you: [docs/watchers.md](docs/watchers.md). Adding a watcher is one file: [CONTRIBUTING.md](CONTRIBUTING.md).

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/maimon33/threads/main/install.sh | bash     # macOS / Linux
```

```powershell
irm https://raw.githubusercontent.com/maimon33/threads/main/install.ps1 | iex           # Windows
```

Details, options and uninstalling: [docs/INSTALL.md](docs/INSTALL.md).

For development: `npm install`, then `npm start` (tied to the terminal) or `npm run app` (detached).

- `Cmd/Ctrl+Shift+Space` anywhere, or 🔍 in the strip: type to find a thread, or type a new one and press Enter. Esc closes it; Esc again collapses the strip into a small always-on-top bubble (click it to reopen).
- Tags: `#pid 4242` rings when that process exits, `#idle 10` sets the idle limit in minutes.
- A new thread links to the app you were in. `↗ App` jumps back; `📎` re-links to the app you were last in. Window titles show if you grant Accessibility.
- Threads show only their name. Click a name to show its options (this also resets the idle timer); double-click it, or use ✎, to rename.
- ⚙ in the strip (or Settings… in the menu bar, ⌘,) holds the options: shortcut, start at login (off by default), idle time, sounds, quiet hours, appearance (theme, accent color, opacity, text size, width, corner, bubble shape and size) and the browser pairing code.

MIT licensed. See [LICENSE](LICENSE).
