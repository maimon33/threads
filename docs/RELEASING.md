# Releasing the Mac app

Pushing a tag `vX.Y.Z` that matches `package.json` runs `.github/workflows/release.yml` and publishes a GitHub release.

```bash
npm version patch
git push --follow-tags
```

Then copy the Homebrew file from the run's summary page to [homebrew-tap](https://github.com/maimon33/homebrew-tap). Users install with `brew install maimon33/tap/threads`.

| | Without the Apple secrets | With the Apple secrets |
|---|---|---|
| Release files | `Threads-X.Y.Z.zip` and a prebuilt bottle, for Homebrew only | signed and notarized `.dmg` and `.pkg` |
| Homebrew | formula (`build/formula.rb`) | cask (`build/cask.rb`) |

macOS only checks downloads marked as quarantined. Browsers and Homebrew casks add that mark, so an unsigned dmg, pkg or cask is blocked until the user allows it in System Settings → Privacy & Security. Homebrew formulas don't add it, so the formula opens normally. When you switch to the cask, delete the formula from the tap.

An unsigned app has no stable identity, so macOS can ask again for permissions such as Accessibility after each update.

## Signing: one-time setup

You need a paid [Apple Developer Program](https://developer.apple.com/programs/) membership, and must be its Account Holder.

1. In Keychain Access, choose Certificate Assistant → Request a Certificate From a Certificate Authority, and save the request to disk.
2. On [Certificates](https://developer.apple.com/account/resources/certificates/list), use that request to create a **Developer ID Application** and a **Developer ID Installer** certificate. Open both downloads to add them to your keychain.
3. In Keychain Access, export each one with its private key as a password-protected `.p12`.
4. In [App Store Connect → Users and Access → Integrations](https://appstoreconnect.apple.com/access/integrations/api), create a team API key with the Developer role and download the `.p8`.
5. Add these [repository secrets](https://github.com/maimon33/threads/settings/secrets/actions):

| Secret | Value |
|---|---|
| `CSC_LINK` | `base64 -i application.p12` |
| `CSC_KEY_PASSWORD` | its password |
| `CSC_INSTALLER_LINK` | `base64 -i installer.p12` |
| `CSC_INSTALLER_KEY_PASSWORD` | its password |
| `APPLE_API_KEY` | the contents of the `.p8` file |
| `APPLE_API_KEY_ID` | the key's ID |
| `APPLE_API_ISSUER` | the issuer ID shown above the keys |

Keep the `.p12` and `.p8` files out of the repo.

## Local build

No Apple account needed. Add `-c.mac.identity=- -c.mac.hardenedRuntime=false` after `npm run dist --` to build the dmg and pkg instead.

```bash
npm run dist:unsigned
```
