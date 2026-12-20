# threads

Always-visible working memory for your desktop. See [docs/SPEC.md](docs/SPEC.md).

Watch terminals, browser tabs and agents, and get a bell when they finish, fail or need you: [docs/watchers.md](docs/watchers.md). Adding a watcher is one file: [CONTRIBUTING.md](CONTRIBUTING.md).

```bash
npm install
npm start      # tied to the terminal
npm run app    # detached: keeps running after the terminal closes
```

- `Cmd/Ctrl+Shift+Space` anywhere: quick capture. Enter saves, Esc collapses the strip into a small always-on-top bubble (click it to reopen).
- Tags: `#pid 4242` rings when that process exits, `#idle 10` sets the idle limit in minutes.
- A new thread links to the app you were in. `↗ App` jumps back; `📎` re-links to the app you were last in. Window titles show if you grant Accessibility.
- Change the shortcut: click the ⌨ button at the top of the strip and press the keys you want (Esc cancels). If it's taken, the old one stays.
- Threads show only their name. Click a name to show its options (this also resets the idle timer); double-click it, or use ✎, to rename.
- Start at login is off by default. Turn it on from the menu bar icon → Start at login.

MIT licensed. See [LICENSE](LICENSE).
