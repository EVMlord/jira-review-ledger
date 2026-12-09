# Phase 1 · Review a demo requirement from Jira

The issue panel starts with “Preserve original order” on rev-1. Switching to “Show newest first” changes the revision to rev-2. The adapter supplies the same rev-1 passing evidence for both requests. Only Kelft classifies it. Phase 1 has no acceptance operation, underlying ordering check, issue edits, or persistence.

## What has been exercised

| Scenario | Evidence | Result |
|---|---|---|
| Approved Intent | `kelft check ReviewLedger.kelft --json`, Windows x64, public v0.1.0-alpha.2 | Passed structural check, semantic hash `282d69b065e38a267c1a29676434da7d94e5c246e4d165b19b41e2f3ec6898dc`. Seven mandatory clauses and one scenario reported unverified by the compiler. |
| Same-revision pass / older pass / older fail / same-revision fail / absent | `./test-review.ps1 -Compiler $k` with the verified Windows executable | Passed all five, respectively current / stale / stale / failed / missing. |
| Unknown outcome / dash with pass / revision with missing / missing arguments | Same script | Passed all four usage-error checks, exit 2 each. |
| Original-order demo over HTTP | Windows x64, Node 24.18.0, local JWT signing key, real broker | Passed. HTTP 200, `current`, “The check passed for the current requirement revision.” Observed 8,748 ms. |
| Newest-first demo over HTTP | Same host and evidence | Passed. HTTP 200, `stale`, “The check covered a different requirement revision.” Observed 7,712 ms. |
| Invalid credentials, invalid inputs, native errors and malformed results | `pnpm --dir remote test` | Passed. Tests exercise signature, issuer, audience, app identity and token times, bounded input, output and runtime, nonzero exit, and invalid JSON decisions. |
| Panel bundle and manifest | `pnpm --dir forge run build` and Forge manifest schema validation with example app ID and HTTPS origin | Passed locally. |
| Linux host rehearsal | Ubuntu 26.04 x86-64 on WSL2, kernel 6.18.33.2, bubblewrap 0.11.1 | Failed before native execution. User namespace and bind-mount probe passed. Both doctor and broker probe reported `K0600: pinned bundle file type, mode or size changed`. Preserving extraction modes gave the same result. A stock Ubuntu 24.04 Docker container also denied unprivileged `unshare --user true`. |
| Ubuntu 24.04.5 native rehearsal | WSL2 x86-64, kernel 6.18.33.2-microsoft-standard-WSL2, user `reviewledger` (UID 1000), bubblewrap 0.9.0-1ubuntu0.3, glibc 2.39-0ubuntu8.9 | Passed. Doctor exited 0 in 671 ms. Both commands exited 0 and matched the full JSON shown in the README. Original order returned current in 11,307 ms. Newest first returned stale in 11,198 ms. |
| Ubuntu 24.04.5 HTTP rehearsal | Same Linux user and compiler, Node 24.22.1, pnpm 9.15.9, loopback HTTP, locally signed token | Passed all five tests with zero skips. HTTP 200 with the exact current and stale decisions in 11,309 ms and 11,213 ms respectively. |
| Public HTTPS authentication boundary | Cloudflare Quick Tunnel to the Ubuntu 24.04.5 adapter | Passed. A tokenless `POST /review` returned HTTP 401 and `{"error":"unauthorized"}` through both loopback and public HTTPS. |
| Development deployment and Jira installation | Source `18c3f75`, Forge CLI 16.1.0, app version 2.0.0, site `review-ledger-dev.atlassian.net` | Passed. Forge lint found no issues. After installation, `forge install list` showed development, Jira, major version 2, up-to-date. |
| Installed panel, original order | Signed-in Edge on KAN-1, development 2.1.0, fresh **Review evidence** request | Passed in approximately 12.02 s. Displayed “current — The check passed for the current requirement revision.” |
| Installed panel, newest first | Same panel and same rev-1 passing evidence, automatic request on selection change | Passed in approximately 11.92 s. Displayed “stale — The check covered a different requirement revision.” Both interactions used the read-only review operation. |
| Authorized human accepts / unauthorized user denied / concurrent edit invalidates acceptance | Phase 2, real issue and users with owner-approved permissions | Still unverified. |

The exact declarations checked together were `app`, `intent`, `behavior`, `feature`, seven labeled `must` clauses and a named nested `scenario` containing `given`, `and`, `when` and `then`. The external tests above do not write Kelft ledger events. [Pinned Intent grammar](https://github.com/kelftlang/kelft/blob/v0.1.0-alpha.2/spec/intent-v0.2.md)

## Reproduce the local panel boundary

From the repository root, use Node 24.22.1, pnpm 9.15.9, and the public compiler verified by the README. With nvm-windows, install Node once with `nvm install 24.22.1`, then activate it for this PowerShell session with the line below. Run `corepack.cmd enable pnpm` once for that Node installation to make the pnpm shim available. Both packages pin their package manager version.

```powershell
$env:Path = (Join-Path $env:NVM_HOME 'v24.22.1') + ';' + $env:Path
corepack.cmd enable pnpm
pnpm.cmd --dir remote install --frozen-lockfile
$env:KELFT_BIN = (Get-Command kelft.exe).Source
pnpm.cmd --dir remote test
pnpm.cmd --dir forge install --frozen-lockfile
pnpm.cmd --dir forge run build
```

On Windows x64, the Node 24.22.1 and pnpm 9.15.9 migration rehearsal passed all five remote tests. The native HTTP requests returned current in 7,602 ms and stale in 7,746 ms.

The HTTP test signs temporary tokens and runs a loopback server. Setting `KELFT_BIN` enables both real native calls. Without it, the suite explicitly skips the native rehearsal.

## Set up the Jira site and login

1. Follow the hackathon's developer-site link, sign in, enable Jira, and finish the setup wizard. Use a separate site where you are an admin. Create a project and one sample issue. Record the hostname and issue key. [Atlassian developer site signup](https://go.atlassian.com/cloud-dev)
2. In your Atlassian profile choose **Create API token with scopes**, select **Forge**, review the recommended scopes, and choose an expiry. In PowerShell from the repository root, run `pnpm.cmd --dir forge exec forge login`. Enter your account email and token interactively. Confirm with `pnpm.cmd --dir forge exec forge whoami`. Keep the token out of chat, Git, command arguments, and logs. [Forge login instructions](https://developer.atlassian.com/platform/forge/getting-started/)
3. Use your existing development app ARI if one exists. For a first registration, the local CLI updates the manifest in its working directory. Run it in a temporary directory with a copy of the manifest so the repository keeps its configurable app identity. Review the developer-space and terms prompts yourself. The example configuration here is for registration only.

```powershell
$forge = (Resolve-Path forge/node_modules/.bin/forge.cmd).Path
$registration = New-Item -ItemType Directory (Join-Path $env:TEMP ('ledger-registration-' + [guid]::NewGuid()))
Copy-Item forge/manifest.yml $registration
Push-Location $registration
try {
    $env:REVIEW_LEDGER_APP_ID = 'ari:cloud:ecosystem::app/00000000-0000-4000-8000-000000000001'
    $env:REVIEW_LEDGER_REMOTE_URL = 'https://review.example.com'
    & $forge register 'Review Ledger for Jira'
    if ($LASTEXITCODE) { throw 'Registration failed' }
    Get-Content manifest.yml | Select-String 'ari:cloud:ecosystem::app/'
} finally { Pop-Location }
```

Use the **assigned** app ARI from registration or the developer console for both the remote service and deployment.

## Prepare the HTTPS remote

### Ubuntu 24.04 compatibility rehearsal, December 9, 2026

Installed a separate distribution with `wsl --install -d Ubuntu-24.04 --no-launch`. The shipped image had glibc 2.39-0ubuntu8.8. The ordinary-user namespace probe passed, but doctor exited 1 and both review commands exited 125 with `K0600: pinned input changed while snapshotting`. All 275 extracted file modes matched the release manifest. Comparing the six published host inputs identified two differences: the SHA-256 of the host dynamic loader and the size and SHA-256 of the host libc. The other four inputs matched. [Tagged supervisor inventory](https://github.com/kelftlang/kelft/blob/v0.1.0-alpha.2/bootstrap/linux-x86_64/supervisor.json)

For this local test, installed the matching Ubuntu builds of `libc6`, `libc-bin` and `locales` (2.39-0ubuntu8.9) using the Ubuntu-signed `noble-updates main` index at `https://snapshot.ubuntu.com/ubuntu/20261001T000000Z`. The snapshot list was scoped to the rehearsal install command. Its signed index also authenticated the package hashes used for download retries. After installation, the size, mode and SHA-256 of all six host inputs matched. The Linux archive and checksum inventory both passed GitHub attestation verification against the release workflow. The archive SHA-256 was `1fc5982ccbbeaa14708bfe7093719115f895e734a92b7d0febb5431a81f4b259`.

To repeat the checks on this machine, open the prepared distribution from PowerShell with `wsl -d Ubuntu-24.04 -u reviewledger`, then run:

```sh
set -eu
export KELFT_BIN="$HOME/phase1/tool/bin/kelft"
export PATH="$HOME/phase1/node-dist/node-v24.22.1-linux-x64/bin:$PATH"
cd "$HOME/phase1/project"
bwrap --unshare-user --ro-bind / / /bin/true
"$KELFT_BIN" version
"$KELFT_BIN" doctor --json
time "$KELFT_BIN" run review.kelft --project-root . -- rev-1 rev-1 pass
time "$KELFT_BIN" run review.kelft --project-root . -- rev-2 rev-1 pass
cd "$HOME/phase1/app/remote"
corepack pnpm install --frozen-lockfile
corepack pnpm test
```

The directories above contain rehearsal copies. For a new host or source revision, use the checkout-based steps below and verify the host independently. The local measurements exclude public ingress, Forge and Jira.

### Set up a deployment host

Use an approved Linux x86-64 host with Node 24.22.1, pnpm 9.15.9, GitHub CLI, bubblewrap, and working unprivileged user namespaces. The release identifies Ubuntu 24.04 / glibc 2.39 as the target baseline. Execute the following from the checkout as the intended service user before configuring public ingress. An existing host with an HTTPS reverse proxy is sufficient. Obtain owner approval before arranging paid hosting. [Release installation contract](https://github.com/kelftlang/kelft/blob/v0.1.0-alpha.2/docs/install.md)

```sh
set -eu
repo=$(pwd)
install_root=$(mktemp -d)
cd "$install_root"
package=kelft-v0.1.0-alpha.2-linux-x86_64.tar.gz
gh release download v0.1.0-alpha.2 --repo kelftlang/kelft \
  --pattern "$package" --pattern SHA256SUMS --pattern attestations.json
for asset in SHA256SUMS "$package"; do
  gh attestation verify "$asset" --bundle attestations.json --repo kelftlang/kelft \
    --signer-workflow kelftlang/kelft/.github/workflows/release.yml
done
awk -v p="$package" '$2 == p {print; found=1} END {exit !found}' SHA256SUMS > selected.sha256
sha256sum -c selected.sha256
mkdir tool project
tar -xzpf "$package" -C tool
cp "$repo/review.kelft" project/
export KELFT_BIN="$install_root/tool/bin/kelft" REVIEW_PROJECT="$install_root/project"
cd "$REVIEW_PROJECT"
uname -srmo
bwrap --version
bwrap --unshare-user --ro-bind / / /bin/true
"$KELFT_BIN" version
"$KELFT_BIN" doctor --json
"$KELFT_BIN" run review.kelft --project-root . -- rev-1 rev-1 pass
"$KELFT_BIN" run review.kelft --project-root . -- rev-2 rev-1 pass
cd "$repo"
pnpm --dir remote install --frozen-lockfile
pnpm --dir remote test
export REVIEW_LEDGER_APP_ID='ari:cloud:ecosystem::app/REPLACE-WITH-ASSIGNED-ID'
pnpm --dir remote start
```

For continued deployment, put the verified tool and single-file project under stable, service-owned paths and use those absolute paths in the service environment. The adapter listens on loopback port 8787. On the same host, route the public domain through your existing TLS proxy to that listener. For example, with Caddy and a DNS name pointing to the host, use the following site block with your real hostname. Keep request headers, tokens and bodies out of access logs.

```caddyfile
review.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

A `POST /review` without a bearer token should return 401 through the public URL. Forge sends the panel's demo revision and an invocation token. The adapter verifies its signature with Atlassian's commercial-cloud JWKS, issuer, audience, time claims and signed app ID. It requests no Jira OAuth tokens, invokes only the configured executable and source, and stores no decisions. [Forge Remote verification](https://developer.atlassian.com/platform/forge/remote/essentials/)

## Install and demonstrate

The Phase 1 live demonstration completed on December 9, 2026. Development 2.0.0 initially displayed “Review unavailable.” Forge sent the media type twice (`application/json, application/json`) and the authenticated adapter returned 415. Development 2.1.0 used source `18c3f75` plus the panel change removing the explicit Content-Type header. Forge supplied the header for the JSON body. The remote ran the original adapter and native reviewer.

On KAN-1, the Edge accessibility tree exposed the installed panel under **View app actions → Review Ledger**. For each timed interaction a stopwatch covered activation, the visible “Checking evidence…” state, and detection of the final rendered text. The observations were 12,019 ms and 11,921 ms respectively, including accessibility polling overhead. The temporary tunnel and local adapter were stopped after both results appeared. Repeating the live check requires a reachable remote and the corresponding origin in the deployment.

On December 9, 2026, the WSL copies of the adapter and reviewer matched the clean checkout at `18c3f75`. The unprivileged adapter used the verified public Linux Kelft v0.1.0-alpha.2 and registered app ID `ari:cloud:ecosystem::app/3c2506fb-cb89-47ee-8aaf-3acb1f0da9a7`. With the adapter running on loopback, the rehearsal used the following ingress commands in separate terminals. Each Quick Tunnel session assigns a temporary HTTPS origin.

```sh
cloudflared tunnel --url http://127.0.0.1:8787 --no-autoupdate
curl -sS -X POST -w ' %{http_code}\n' "$REVIEW_LEDGER_REMOTE_URL/review"
```

The Linux x86-64 cloudflared 2026.12.0 binary matched the SHA-256 digest published on its GitHub release. The deployment commands below targeted the development environment. The initial installation list was empty, and the final installation ID was `d5ed833d-8e2c-43bb-8e46-c611660a3625`. Refresh [KAN-1](https://review-ledger-dev.atlassian.net/jira/browse/KAN-1) after installation to load the issue panel.

In PowerShell from the checkout, replace the three example values with the assigned app ARI, working HTTPS origin, and development-site hostname.

```powershell
$env:REVIEW_LEDGER_APP_ID = 'ari:cloud:ecosystem::app/REPLACE-WITH-ASSIGNED-ID'
$env:REVIEW_LEDGER_REMOTE_URL = 'https://YOUR-REVIEWER-HOST'
$site = 'YOUR-SITE.atlassian.net'
Set-Location forge
pnpm.cmd run build
pnpm.cmd exec forge lint
pnpm.cmd exec forge deploy --environment development
pnpm.cmd exec forge install --environment development --product Jira --site $site
```

Open the sample issue and select **Review Ledger** in the issue's app actions. With **Preserve original order (rev-1)** selected, record the displayed status and full reason. Select **Show newest first (rev-2)** and record them again. Compare both responses to the HTTP rows above. Capture elapsed time for each invocation in the browser's network timing view without exporting headers. Record the site, issue, installed app version, compiler version, Linux host, timing, and both visible results before marking Phase 1 complete. [Jira issue panel](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-panel/) · [Remote invocation from a frontend](https://developer.atlassian.com/platform/forge/remote/calling-from-frontend/)
