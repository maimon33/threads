cask "threads" do
  version "VERSION"
  sha256 "SHA256"

  url "https://github.com/maimon33/threads/releases/download/v#{version}/Threads-#{version}.dmg"
  name "Threads"
  desc "Always-visible working memory for terminals, browser tabs and agents"
  homepage "https://github.com/maimon33/threads"

  depends_on macos: :monterey

  app "Threads.app"
  binary "#{appdir}/Threads.app/Contents/Resources/bin/threads"

  uninstall quit: "io.github.maimon33.threads"

  zap trash: [
    "~/Library/Application Support/threads",
    "~/Library/Preferences/io.github.maimon33.threads.plist",
  ]
end
