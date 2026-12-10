# Standalone Kelft issue panel

Copy this directory into an empty project. Install Node 24.22.1, pnpm 9.15.9, Git, tar and the public Kelft v0.1.0-alpha.3 executable for your platform. Set `KELFT_BIN` to the absolute path to the executable or put it on PATH. The build downloads the pinned public compiler libraries automatically.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

The lockfile pins the bundled npm tarball by integrity. Its SHA-256 digest is in `vendor/SHA256SUMS`. To switch to a published registry version use `pnpm add --save-exact @evmlord/kelft-forge-binding@0.2.1`, then build, test and commit the updated lockfile. To roll back, restore the previous dependency and lockfile, rebuild, and redeploy.

The [versioned GitHub release](https://github.com/EVMlord/jira-review-ledger/releases/tag/forge-binding-v0.2.1) distributes the tarball and its checksum. To retrieve a fresh copy from that channel, run the following in the starter directory, then run the frozen install, build and test commands above.

```sh
gh release download forge-binding-v0.2.1 --repo EVMlord/jira-review-ledger --pattern '*.tgz' --pattern SHA256SUMS --dir vendor --clobber
```

In PowerShell compare `(Get-FileHash vendor/*.tgz).Hash` with the first column of `vendor/SHA256SUMS`. On Linux use `(cd vendor && sha256sum -c SHA256SUMS)`; on macOS use `(cd vendor && shasum -a 256 -c SHA256SUMS)`.

Sign in with the Forge CLI and run these commands from your own copy. Registration replaces the placeholder manifest ID with a new app ID. Use a Jira development site where you can install apps.

```sh
pnpm exec forge register "Kelft issue key starter"
pnpm exec forge deploy --environment development
pnpm exec forge install --environment development --product jira --site YOUR-SITE.atlassian.net
```

On two separate Jira issues, open **Kelft issue key** and click **Show issue key**. Each panel should display its own key. The resolver reads it from the Forge invocation context. The app uses the default Custom UI script policy.

### Ubuntu 24.04 x64

The alpha compiler checks the exact Linux loader, libc, bubblewrap, and several libraries. On an Ubuntu host with bubblewrap installed and ordinary-user namespace support, run these commands from the starter directory if the alpha reports a pinned input mismatch. The helper verifies replacement files against the public compiler inventory and scopes them to the compiler process.

```sh
git clone --branch v0.1.0-alpha.3 --depth=1 --no-checkout https://github.com/kelftlang/kelft.git "$HOME/kelft-alpha3-source"
export KELFT_SOURCE="$HOME/kelft-alpha3-source"
python3 ubuntu-runtime.py "$(command -v kelft)" "$KELFT_SOURCE" "$HOME/kelft-alpha3-runtime"
export KELFT_BIN="$HOME/kelft-alpha3-runtime/run-kelft"
pnpm build
pnpm test
```

The expected SHA-256 of the decoded starter Wasm module is `3e3dd08d23356b6040d78894d9b1d20f360c005a0c78ef89605bfea1824923ad`. The two-issue verification used a separately registered starter in Forge development and displayed KAN-5 and KAN-6.
