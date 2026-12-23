# Releasing the Mac app

Pushing a tag `vX.Y.Z` that matches `package.json` runs `.github/workflows/release.yml`. It builds a universal (Apple silicon + Intel) `Threads-X.Y.Z.dmg` and `.pkg`, signs and notarizes them, checks that Gatekeeper accepts them, and publishes a GitHub release. It fails instead of publishing anything unsigned.

```bash
npm version patch
git push --follow-tags
```

Then copy the cask from the run's summary page to `Casks/threads.rb` in [homebrew-tap](https://github.com/maimon33/homebrew-tap). Users install with `brew install --cask maimon33/tap/threads`.

## One-time setup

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

## Local test build

No Apple account needed. macOS blocks this build on other Macs.

```bash
npm run dist -- -c.mac.identity=- -c.mac.hardenedRuntime=false
```
