# Threads installer for Windows. macOS and Linux: install.sh.
#
#   irm https://raw.githubusercontent.com/maimon33/threads/main/install.ps1 | iex
#   .\install.ps1 [-Dir DIR] [-ClaudeHooks] [-NoLaunch]
#   .\install.ps1 -Uninstall [-Purge]
#
# Run it again to update.
param(
  [string]$Dir = "",
  [switch]$ClaudeHooks,
  [switch]$NoLaunch,
  [switch]$Uninstall,
  [switch]$Purge
)
$ErrorActionPreference = 'Stop'

$Repo = if ($env:THREADS_REPO) { $env:THREADS_REPO } else { 'https://github.com/maimon33/threads.git' }
$Bin = Join-Path $env:LOCALAPPDATA 'threads\bin'
$Data = Join-Path $env:APPDATA 'threads'
$Shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'Threads.lnk'

function Say($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
function Die($msg) { Write-Host "Error: $msg" -ForegroundColor Red; exit 1 }

# Use the checkout this script lives in, unless -Dir was given or the script was piped from the web.
$OwnCheckout = $false
if (-not $Dir) {
  $SelfDir = if ($PSScriptRoot) { $PSScriptRoot } else { '' }
  $Pkg = if ($SelfDir) { Join-Path $SelfDir 'package.json' } else { '' }
  if ($Pkg -and (Test-Path $Pkg) -and ((Get-Content $Pkg -Raw) -match '"name": "threads"')) { $Dir = $SelfDir; $OwnCheckout = $true }
  else { $Dir = Join-Path $env:LOCALAPPDATA 'threads-app' }
}
$Electron = Join-Path $Dir 'node_modules\electron\dist\electron.exe'

function Remove-FromUserPath($path) {
  $current = [Environment]::GetEnvironmentVariable('Path', 'User')
  $parts = ($current -split ';') | Where-Object { $_ -and $_ -ne $path }
  [Environment]::SetEnvironmentVariable('Path', ($parts -join ';'), 'User')
}

if ($Uninstall) {
  Say 'Stopping Threads'
  Get-CimInstance Win32_Process -Filter "Name = 'electron.exe'" | Where-Object { $_.CommandLine -like "*$Dir*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  if ((Test-Path (Join-Path $Dir 'cli\threads.js')) -and (Get-Command node -ErrorAction SilentlyContinue)) {
    node (Join-Path $Dir 'cli\threads.js') uninstall-claude-hooks
  }
  Remove-Item $Shortcut, $Bin -Recurse -Force -ErrorAction SilentlyContinue
  Remove-FromUserPath $Bin
  if (-not $OwnCheckout) { Remove-Item $Dir -Recurse -Force -ErrorAction SilentlyContinue; Say "Removed $Dir" }
  if ($Purge) { Remove-Item $Data -Recurse -Force -ErrorAction SilentlyContinue; Say "Removed your threads and settings ($Data)" }
  else { Say "Kept your threads and settings in $Data (use -Purge to remove)" }
  Say 'Threads is uninstalled.'
  exit 0
}

# 1. Requirements
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Die 'Node.js 20 or newer is required. Install it from https://nodejs.org (or: winget install OpenJS.NodeJS.LTS), then run this again.' }
$NodeMajor = [int](node -p 'process.versions.node.split(".")[0]')
if ($NodeMajor -lt 20) { Die "Node.js 20 or newer is required (found $(node -v))." }

# 2. Get the code
if ($OwnCheckout) { Say "Using this checkout: $Dir" }
elseif (Test-Path (Join-Path $Dir '.git')) { Say "Updating $Dir"; git -C $Dir pull --ff-only; if ($LASTEXITCODE) { Die 'git pull failed' } }
else {
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Die 'git is required to download Threads (winget install Git.Git).' }
  Say "Downloading Threads into $Dir"
  git clone --depth 1 $Repo $Dir
  if ($LASTEXITCODE) { Die 'git clone failed' }
}

# 3. Dependencies (Electron is about 250 MB)
Say 'Installing dependencies'
Push-Location $Dir
npm ci --no-audit --no-fund --loglevel=error
$failed = $LASTEXITCODE
Pop-Location
if ($failed) { Die 'npm ci failed' }

# 4. The `threads` command
New-Item -ItemType Directory -Force $Bin | Out-Null
Set-Content (Join-Path $Bin 'threads.cmd') "@node `"$Dir\cli\threads.js`" %*" -Encoding ASCII
$UserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if (($UserPath -split ';') -notcontains $Bin) {
  [Environment]::SetEnvironmentVariable('Path', (($UserPath, $Bin) -join ';').Trim(';'), 'User')
  Say "Added $Bin to your PATH (open a new terminal to use the threads command)"
}

# 5. Start Menu shortcut
$Shell = New-Object -ComObject WScript.Shell
$Link = $Shell.CreateShortcut($Shortcut)
$Link.TargetPath = $Electron
$Link.Arguments = "`"$Dir`""
$Link.WorkingDirectory = $Dir
$Link.Description = 'Threads: always-visible working memory'
$Link.Save()
Say 'Added Threads to the Start Menu'

# 6. Optional integrations
if ($ClaudeHooks) { node (Join-Path $Dir 'cli\threads.js') install-claude-hooks }

# 7. Launch
if (-not $NoLaunch) { Say 'Starting Threads'; Start-Process $Electron -ArgumentList "`"$Dir`"" }

Write-Host @"

Threads is installed.
  * Capture from anywhere: Ctrl+Shift+Space (change it with the keyboard button in the strip)
  * Watch a command:       threads watch -- npm test
  * Claude Code hooks:     .\install.ps1 -ClaudeHooks
  * Browser extension:     see docs\INSTALL.md
  * Update: run this again. Uninstall: .\install.ps1 -Uninstall
"@
