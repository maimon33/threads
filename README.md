# threads

Always-visible working memory for your desktop. See [docs/SPEC.md](docs/SPEC.md).

```bash
npm install
npm start      # tied to the terminal
npm run app    # detached: keeps running after the terminal closes
```

- `Cmd/Ctrl+Shift+Space` anywhere: quick capture. Enter saves, Esc collapses the strip into a small always-on-top bubble (click it to reopen).
- Tags: `#pid 4242` rings when that process exits, `#idle 10` sets the idle limit in minutes.
- A new thread links to the app you were in. `↗ App` jumps back; `📎` re-links to the app you were last in. Window titles show if you grant Accessibility.
- Shortcut taken by another app? Pick another under the menu bar icon → Capture shortcut.
- Click a title to say "I'm on it" (resets the idle timer).
