# threads

Always-visible working memory for your desktop. See [docs/SPEC.md](docs/SPEC.md).

```bash
npm install
npm start
```

- `Cmd/Ctrl+Shift+Space` anywhere: quick capture. Enter saves, Esc collapses the strip into a small always-on-top bubble (click it to reopen).
- Tags: `#pid 4242` rings when that process exits, `#idle 10` sets the idle limit in minutes.
- Click a title to say "I'm on it" (resets the idle timer).
