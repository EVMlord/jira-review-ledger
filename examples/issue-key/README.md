# Standalone Kelft issue panel

Copy this directory into an empty project. Install Node 24.22.1, pnpm 9.15.9, Git, tar and the public Kelft v0.1.0-alpha.2 executable for your platform. Set `KELFT_BIN` to the absolute path to the executable or put it on PATH. The build downloads the pinned public compiler libraries automatically.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

The lockfile pins the bundled npm tarball by integrity. Its SHA-256 digest is in `vendor/SHA256SUMS`. To switch to a published registry version use `pnpm add --save-exact @evmlord/kelft-forge-binding@0.2.0`, then build, test and commit the updated lockfile. To roll back, restore the previous dependency and lockfile, rebuild, and redeploy.

Sign in with the Forge CLI and run these commands from your own copy. Registration replaces the placeholder manifest ID with a new app ID. Use a Jira development site where you can install apps.

```sh
pnpm exec forge register "Kelft issue key starter"
pnpm exec forge deploy --environment development
pnpm exec forge install --environment development --product jira --site YOUR-SITE.atlassian.net
```

On two separate Jira issues, open **Kelft issue key** and click **Show issue key**. Each panel should display its own key. The resolver reads it from the Forge invocation context. The app uses the default Custom UI script policy.
