# Installing Threads

Threads runs on macOS, Windows and Linux. On macOS, install it with Homebrew. On Windows and Linux it installs from source for now.

## macOS: Homebrew

```bash
brew install maimon33/tap/threads
```

This installs the app and the `threads` command. You don't need Node.js or git. Start it with:

```bash
open "$(brew --prefix threads)/Threads.app"
```

Update with `brew upgrade threads`. The app is not signed by Apple yet, so macOS can ask again for permissions such as Accessibility after an update.

The rest of this page covers installing from source, which also works on macOS.

## Requirements

- **Node.js 20 or newer** ([nodejs.org](https://nodejs.org), `brew install node`, `winget install OpenJS.NodeJS.LTS`, or [nvm](https://github.com/nvm-sh/nvm))
- **git**
- About 300 MB of disk space (most of it is Electron)

## Quick install

**macOS / Linux**

```bash
curl -fsSL https://raw.githubusercontent.com/maimon33/threads/main/install.sh | bash
```

**Windows** (PowerShell)

```powershell
irm https://raw.githubusercontent.com/maimon33/threads/main/install.ps1 | iex
```

The installer:

1. Checks for Node.js and git.
2. Downloads Threads into `~/.threads-app` (Windows: `%LOCALAPPDATA%\threads-app`). If you run it from inside a checkout, it uses that checkout instead.
3. Installs dependencies with `npm ci`.
4. Adds the `threads` command (`~/.local/bin`, or `%LOCALAPPDATA%\threads\bin` on Windows, which it adds to your PATH).
5. Adds a launcher: `~/Applications/Threads.app` on macOS (find it with Spotlight), the applications menu on Linux, or the Start Menu on Windows.
6. Starts Threads.

It does not touch your shell, Claude Code settings or login items unless you ask (see below). To update, run it again.

### Options

| macOS / Linux | Windows | What it does |
|---|---|---|
| `--dir DIR` | `-Dir DIR` | Install somewhere else |
| `--shell-hook` | (not yet) | Add the shell hook to `~/.zshrc` / `~/.bashrc`, so long commands in pinned tabs ring |
| `--claude-hooks` | `-ClaudeHooks` | Add Claude Code hooks, so each session pins its tab and rings when it needs you |
| `--no-launch` | `-NoLaunch` | Don't start Threads at the end |
| `--uninstall` | `-Uninstall` | Remove Threads; your threads and settings are kept |
| `--uninstall --purge` | `-Uninstall -Purge` | Also delete your threads and settings |

With the piped one-liner, pass options like this: `curl -fsSL …/install.sh | bash -s -- --shell-hook --claude-hooks`.

## From a clone

```bash
git clone https://github.com/maimon33/threads.git
cd threads
./install.sh          # Windows: .\install.ps1
```

Or run it without installing anything: `npm install && npm start`.

## After installing

- **Capture shortcut:** `Cmd/Ctrl+Shift+Space`. Record your own in ⚙ Settings.
- **Start at login:** off by default. Threads offers it once, and you can switch it any time in ⚙ Settings.
- **Terminal watchers, shell hook and Claude Code:** see [watchers.md](watchers.md).

### Browser extension (Chrome, Edge, Brave, Arc)

1. Open `chrome://extensions` (Edge: `edge://extensions`) and turn on **Developer mode**.
2. Choose **Load unpacked** and pick the `extension` folder inside the install folder (`~/.threads-app/extension`). With Homebrew, run `open "$(brew --prefix threads)/Threads.app/Contents/Resources"` to find it.
3. In Threads, open ⚙ Settings and copy the **pairing code**. Paste it in the extension's options page.

## Platform notes

**macOS**
- The first time you pin an iTerm2 or Terminal tab, macOS asks whether Threads may control it. Say OK.
- To show window titles on linked threads, allow Threads under System Settings → Privacy & Security → Accessibility. This is optional.
- When installed from source, the Dock and menu bar show the Electron icon.

**Linux**
- Tested on Debian 12 (bookworm). Desktop distros already have Electron's libraries. Minimal or server installs need them: `sudo apt install libnss3 libgtk-3-0 libasound2 libgbm1 libxss1`.
- If Electron's sandbox helper isn't set up, the launcher runs with `--no-sandbox` and the installer tells you so. Threads only loads its own local files. To use the sandbox, run the `chown`/`chmod` command the installer prints, then run the installer again.
- The tray icon needs a system tray. On GNOME, install the AppIndicator extension.
- Linking threads to apps and pinning terminal tabs are macOS-only for now. Terminal watchers and the browser extension work.

**Windows**
- `threads watch` works, but without a real terminal (no colors or interactive prompts) for now.
- The shell hook is zsh/bash only. PowerShell support is welcome as a contribution.
- Before uninstalling, turn off **Start at login** in the tray menu if you turned it on.

## Uninstall

With Homebrew, quit Threads and run `brew uninstall threads`. Your threads and settings are kept. From source:

```bash
~/.threads-app/install.sh --uninstall          # add --purge to delete your threads too
```

```powershell
& "$env:LOCALAPPDATA\threads-app\install.ps1" -Uninstall
```

This stops Threads and removes the launcher, the `threads` command, the shell hook, the Claude Code hooks, the macOS/Linux start-at-login entry and the install folder.
