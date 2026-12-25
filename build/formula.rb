class Threads < Formula
  desc "Always-visible working memory for terminals, browser tabs and agents"
  homepage "https://github.com/maimon33/threads"
  url "https://github.com/maimon33/threads/releases/download/vVERSION/Threads-VERSION.zip", using: :nounzip
  sha256 "SHA256"
  license "MIT"

  bottle do
    root_url "https://github.com/maimon33/threads/releases/download/vVERSION"
    sha256 cellar: :any_skip_relocation, all: "BOTTLE_SUM"
  end

  depends_on :macos

  def install
    # Homebrew rewrites libraries it installs, which breaks the app's signature. Unpack after that step.
    prefix.install "Threads-#{version}.zip" => "Threads.zip"
    (bin/"threads").write <<~SH
      #!/bin/sh
      exec "#{opt_prefix}/Threads.app/Contents/Resources/bin/threads" "$@"
    SH
  end

  post_install_steps do
    if_path_exists "Threads.zip", base: :prefix do
      run "/usr/bin/ditto", args: ["-x", "-k", "{{prefix}}/Threads.zip", "{{prefix}}"]
      remove "Threads.zip", base: :prefix
    end
  end

  def caveats
    <<~EOS
      Start Threads with:
        open #{opt_prefix}/Threads.app
    EOS
  end

  test do
    assert_match "exit", shell_output("#{bin}/threads detectors")
  end
end
