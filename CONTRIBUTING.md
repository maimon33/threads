# Contributing

Threads is built so that a new thing to watch is one small file. Ideas and PRs are welcome.

```bash
npm install
npm test        # node --test, no extra tools
npm start       # run the app from the terminal
```

## Add a terminal detector

1. Create `cli/detectors/<id>.js`:

   ```js
   module.exports = {
     id: 'docker',
     description: 'One line shown by `threads detectors`.',
     create: opts => ({                  // opts: parsed `threads watch` flags
       onLine(line, ctx) {},             // each complete output line (ANSI stripped)
       onOutput(text, ctx) {},           // raw chunks, for things that aren't lines (progress bars)
       onTick(ctx) {},                   // every second. ctx.proc = { cpu, rssMB } of the process tree
       onExit({ code, signal }, ctx) {}, // once, at the end
     }),
   };
   ```

   Each hook may return an array of `{ level, message }`. `ctx` holds `now`, `startedAt`, `lastOutputAt`, `lastLine` (the unfinished line) and `recentLines`.
2. List it in `cli/detectors/index.js`.
3. Add a case to `test/detectors.test.js`. The runner is pure, so you can feed it text and fake times.

Keep detectors quiet: fire on a transition, not on every line, and rate-limit anything that can repeat.

## Add a browser detector

- **Background** (tab and network events): `extension/detectors/<id>.js` exports `{ id, description, setup(api) }`. Register `chrome.*` listeners in `setup`, check `await api.getPin(tabId)`, and call `api.emit(tabId, { kind, level, message })`. List it in `extension/detectors/index.js`. If it needs a new permission, add it to `manifest.json`.
- **In the page** (DOM and text): `extension/content/detectors/<id>.js` pushes `{ id, description, start(pin, emit) }` onto `window.__threadsDetectors`. Add the file to `CONTENT_FILES` in `extension/background.js`.

## Add a whole new source

Anything that can make an HTTP request can be a watcher, such as an editor plugin, a CI webhook relay, or a Slack bot. Read the API in [docs/watchers.md](docs/watchers.md).

## Levels

`needs-you`, `failed`, `done`, `changed`, `info`. Pick the lowest one that is honest. `info` never rings.
