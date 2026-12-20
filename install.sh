#!/usr/bin/env bash
# Threads installer for macOS and Linux. Windows: install.ps1.
#
#   curl -fsSL https://raw.githubusercontent.com/maimon33/threads/main/install.sh | bash
#   ./install.sh [--dir DIR] [--shell-hook] [--claude-hooks] [--no-launch]
#   ./install.sh --uninstall [--purge]
#
# Run it again to update.
set -euo pipefail

REPO="${THREADS_REPO:-https://github.com/maimon33/threads.git}"
DIR="${THREADS_DIR:-$HOME/.threads-app}"
BIN="$HOME/.local/bin"
OS="$(uname -s)"
SHELL_HOOK=0 CLAUDE_HOOKS=0 LAUNCH=1 UNINSTALL=0 PURGE=0 DIR_GIVEN=0

while [ $# -gt 0 ]; do
  case "$1" in
    --dir) DIR="$2"; DIR_GIVEN=1; shift ;;
    --shell-hook) SHELL_HOOK=1 ;;
    --claude-hooks) CLAUDE_HOOKS=1 ;;
    --no-launch) LAUNCH=0 ;;
    --uninstall) UNINSTALL=1 ;;
    --purge) PURGE=1 ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

say() { printf '\033[1m==>\033[0m %s\n' "$*"; }
die() { printf '\033[31mError:\033[0m %s\n' "$*" >&2; exit 1; }

case "$OS" in
  Darwin) APP_LAUNCHER="$HOME/Applications/Threads.app"; DATA="$HOME/Library/Application Support/threads"
          LOGIN_ITEM="$HOME/Library/LaunchAgents/io.github.maimon33.threads.plist" ;;
  Linux)  APP_LAUNCHER="${XDG_DATA_HOME:-$HOME/.local/share}/applications/threads.desktop"; DATA="${XDG_CONFIG_HOME:-$HOME/.config}/threads"
          LOGIN_ITEM="${XDG_CONFIG_HOME:-$HOME/.config}/autostart/threads.desktop" ;;
  *) die "This script is for macOS and Linux. On Windows, run install.ps1." ;;
esac

# Use the checkout this script lives in, unless --dir was given or the script was piped from curl.
SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
if [ "$DIR_GIVEN" = 0 ] && [ -f "$SELF_DIR/package.json" ] && grep -q '"name": "threads"' "$SELF_DIR/package.json"; then
  DIR="$SELF_DIR"; OWN_CHECKOUT=1
else
  OWN_CHECKOUT=0
fi

RC_MARK="# threads shell hook"
rc_files() { for f in "$HOME/.zshrc" "$HOME/.bashrc"; do [ -f "$f" ] && echo "$f"; done; }

if [ "$UNINSTALL" = 1 ]; then
  say "Stopping Threads"
  pkill -if "electron.* $DIR\$" 2>/dev/null || true
  [ -f "$DIR/cli/threads.js" ] && command -v node >/dev/null && node "$DIR/cli/threads.js" uninstall-claude-hooks || true
  for f in $(rc_files); do
    if grep -q "$RC_MARK" "$f"; then
      { grep -v "$RC_MARK" "$f" || true; } > "$f.threads-tmp"
      cat "$f.threads-tmp" > "$f" && rm "$f.threads-tmp"
      say "Removed the shell hook from $f"
    fi
  done
  rm -rf "$APP_LAUNCHER" "$LOGIN_ITEM"
  [ -L "$BIN/threads" ] && rm "$BIN/threads"
  if [ "$OWN_CHECKOUT" = 0 ]; then rm -rf "$DIR"; say "Removed $DIR"; fi
  if [ "$PURGE" = 1 ]; then rm -rf "$DATA"; say "Removed your threads and settings ($DATA)"; else say "Kept your threads and settings in $DATA (use --purge to remove)"; fi
  say "Threads is uninstalled."
  exit 0
fi

# 1. Requirements
command -v node >/dev/null || die "Node.js 20 or newer is required. Install it from https://nodejs.org (or: brew install node / your package manager / nvm), then run this again."
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || die "Node.js 20 or newer is required (found $(node -v))."
command -v npm >/dev/null || die "npm is required (it comes with Node.js)."

# 2. Get the code
if [ "$OWN_CHECKOUT" = 1 ]; then
  say "Using this checkout: $DIR"
elif [ -d "$DIR/.git" ]; then
  say "Updating $DIR"
  git -C "$DIR" pull --ff-only
else
  command -v git >/dev/null || die "git is required to download Threads."
  say "Downloading Threads into $DIR"
  git clone --depth 1 "$REPO" "$DIR"
fi

# 3. Dependencies (Electron is about 250 MB)
say "Installing dependencies"
(cd "$DIR" && npm ci --no-audit --no-fund --loglevel=error)

# 4. The `threads` command
mkdir -p "$BIN"
chmod +x "$DIR/cli/threads.js"
ln -sf "$DIR/cli/threads.js" "$BIN/threads"
say "Installed the threads command in $BIN"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "    Add $BIN to your PATH to use it, in your shell startup file: export PATH=\"$BIN:\$PATH\"" ;; esac

# 5. App launcher
if [ "$OS" = Darwin ]; then
  ELECTRON="$DIR/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
  mkdir -p "$APP_LAUNCHER/Contents/MacOS"
  cat > "$APP_LAUNCHER/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Threads</string>
  <key>CFBundleExecutable</key><string>Threads</string>
  <key>CFBundleIdentifier</key><string>io.github.maimon33.threads.launcher</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>
</dict></plist>
EOF
  printf '#!/bin/sh\nexec open -n "%s" --args "%s"\n' "$(dirname "$(dirname "$(dirname "$ELECTRON")")")" "$DIR" > "$APP_LAUNCHER/Contents/MacOS/Threads"
  chmod +x "$APP_LAUNCHER/Contents/MacOS/Threads"
  say "Added Threads to ~/Applications (find it with Spotlight)"
else
  ELECTRON="$DIR/node_modules/electron/dist/electron"
  SANDBOX="$DIR/node_modules/electron/dist/chrome-sandbox"
  EXTRA=""
  if [ "$(stat -c '%u %a' "$SANDBOX" 2>/dev/null)" != "0 4755" ]; then
    EXTRA="--no-sandbox"
    echo "    Note: Electron's sandbox helper isn't set up, so Threads runs with --no-sandbox (it only loads its own local files)."
    echo "    To use the sandbox instead: sudo chown root:root '$SANDBOX' && sudo chmod 4755 '$SANDBOX', then run this again."
  fi
  mkdir -p "$(dirname "$APP_LAUNCHER")"
  printf '[Desktop Entry]\nType=Application\nName=Threads\nComment=Always-visible working memory\nExec="%s" %s "%s"\nTerminal=false\nCategories=Utility;\n' "$ELECTRON" "$EXTRA" "$DIR" > "$APP_LAUNCHER"
  say "Added Threads to your applications menu"
fi

# 6. Optional integrations
if [ "$SHELL_HOOK" = 1 ]; then
  for f in $(rc_files); do
    sh_name="$(basename "$f" | sed 's/^\.//; s/rc$//')"
    grep -q "$RC_MARK" "$f" || echo "eval \"\$(node '$DIR/cli/threads.js' shell-init $sh_name)\" $RC_MARK" >> "$f"
    say "Shell hook added to $f (open a new terminal to use it)"
  done
fi
if [ "$CLAUDE_HOOKS" = 1 ]; then node "$DIR/cli/threads.js" install-claude-hooks; fi

# 7. Launch
if [ "$LAUNCH" = 1 ]; then
  say "Starting Threads"
  if [ "$OS" = Darwin ]; then open "$APP_LAUNCHER"; else nohup "$ELECTRON" $EXTRA "$DIR" >/dev/null 2>&1 & fi
fi

cat <<EOF

Threads is installed.
  • Capture from anywhere: Cmd/Ctrl+Shift+Space (change it with the ⌨ button in the strip)
  • Watch a command:       threads watch -- npm test
  • Optional extras:       ./install.sh --shell-hook --claude-hooks
  • Browser extension:     see docs/INSTALL.md
  • Update: run this again. Uninstall: ./install.sh --uninstall
EOF
