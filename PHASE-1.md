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
| Invalid credentials, invalid inputs, native errors and malformed results | `npm --prefix remote test` | Passed. Tests exercise signature, issuer, audience, app identity and token times, bounded input, output and runtime, nonzero exit, and invalid JSON decisions. |
| Panel bundle and manifest | `npm --prefix forge run build` and Forge manifest schema validation with example app ID and HTTPS origin | Passed locally. |
| Linux host rehearsal | Ubuntu 26.04 x86-64 on WSL2, kernel 6.18.33.2, bubblewrap 0.11.1 | Failed before native execution. User namespace and bind-mount probe passed. Both doctor and broker probe reported `K0600: pinned bundle file type, mode or size changed`. Preserving extraction modes gave the same result. A stock Ubuntu 24.04 Docker container also denied unprivileged `unshare --user true`. |
| Installed panel returns both decisions and records no acceptance | Real Jira installation, real Forge invocation tokens, reachable HTTPS Linux host | Still unverified. No site or remote was deployed during the rehearsal. End-to-end Jira latency is outstanding. |
| Authorized human accepts / unauthorized user denied / concurrent edit invalidates acceptance | Phase 2, real issue and users with owner-approved permissions | Still unverified. |

The exact declarations checked together were `app`, `intent`, `behavior`, `feature`, seven labeled `must` clauses and a named nested `scenario` containing `given`, `and`, `when` and `then`. The external tests above do not write Kelft ledger events. [Pinned Intent grammar](https://github.com/kelftlang/kelft/blob/v0.1.0-alpha.2/spec/intent-v0.2.md)

## Reproduce the local panel boundary

From the repository root, use Node 24 and the public compiler verified by the README. PowerShell users can invoke `npm.cmd` for `npm`.

```powershell
npm.cmd --prefix remote ci
$env:KELFT_BIN = (Get-Command kelft.exe).Source
npm.cmd --prefix remote test
npm.cmd --prefix forge ci
npm.cmd --prefix forge run build
```

The HTTP test signs temporary tokens and runs a loopback server. Setting `KELFT_BIN` enables both real native calls. Without it, the suite explicitly skips the native rehearsal.

## Set up the Jira site and login

1. Follow the hackathon's developer-site link, sign in, enable Jira, and finish the setup wizard. Use a separate site where you are an admin. Create a project and one sample issue. Record the hostname and issue key. [Atlassian developer site signup](https://go.atlassian.com/cloud-dev)
2. In your Atlassian profile choose **Create API token with scopes**, select **Forge**, review the recommended scopes, and choose an expiry. In PowerShell from the repository root, run `npm.cmd --prefix forge run forge -- login`. Enter your account email and token interactively. Confirm with `npm.cmd --prefix forge run forge -- whoami`. Keep the token out of chat, Git, command arguments, and logs. [Forge login instructions](https://developer.atlassian.com/platform/forge/getting-started/)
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

Use an approved Linux x86-64 host with Node 24, GitHub CLI, bubblewrap, and working unprivileged user namespaces. The release identifies Ubuntu 24.04 / glibc 2.39 as the target baseline. Execute the following from the checkout as the intended service user before configuring public ingress. An existing host with an HTTPS reverse proxy is sufficient. Obtain owner approval before arranging paid hosting. [Release installation contract](https://github.com/kelftlang/kelft/blob/v0.1.0-alpha.2/docs/install.md)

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
npm --prefix remote ci
npm --prefix remote test
export REVIEW_LEDGER_APP_ID='ari:cloud:ecosystem::app/REPLACE-WITH-ASSIGNED-ID'
npm --prefix remote start
```

For continued deployment, put the verified tool and single-file project under stable, service-owned paths and use those absolute paths in the service environment. The adapter listens on loopback port 8787. On the same host, route the public domain through your existing TLS proxy to that listener. For example, with Caddy and a DNS name pointing to the host, use the following site block with your real hostname. Keep request headers, tokens and bodies out of access logs.

```caddyfile
review.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

A `POST /review` without a bearer token should return 401 through the public URL. Forge sends the panel's demo revision and an invocation token. The adapter verifies its signature with Atlassian's commercial-cloud JWKS, issuer, audience, time claims and signed app ID. It requests no Jira OAuth tokens, invokes only the configured executable and source, and stores no decisions. [Forge Remote verification](https://developer.atlassian.com/platform/forge/remote/essentials/)

## Install and demonstrate

In PowerShell from the checkout, replace the three example values with the assigned app ARI, working HTTPS origin, and development-site hostname.

```powershell
$env:REVIEW_LEDGER_APP_ID = 'ari:cloud:ecosystem::app/REPLACE-WITH-ASSIGNED-ID'
$env:REVIEW_LEDGER_REMOTE_URL = 'https://YOUR-REVIEWER-HOST'
$site = 'YOUR-SITE.atlassian.net'
Set-Location forge
npm.cmd run build
npm.cmd run forge -- lint
npm.cmd run forge -- deploy --environment development
npm.cmd run forge -- install --environment development --product Jira --site $site
```

Open the sample issue and select **Review Ledger** in the issue's app actions. With **Preserve original order (rev-1)** selected, record the displayed status and full reason. Select **Show newest first (rev-2)** and record them again. Compare both responses to the HTTP rows above. Capture elapsed time for each invocation in the browser's network timing view without exporting headers. Record the site, issue, installed app version, compiler version, Linux host, timing, and both visible results before marking Phase 1 complete. [Jira issue panel](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-panel/) · [Remote invocation from a frontend](https://developer.atlassian.com/platform/forge/remote/calling-from-frontend/)
