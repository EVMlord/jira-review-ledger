# Review Ledger for Jira

[![Watch Review Ledger in Jira: a passing check, a changed requirement — 3:40](remote/public/demo-preview.svg)](https://youtu.be/2LxfYKuOrR8)

[Watch the 3:40 demo](https://youtu.be/2LxfYKuOrR8) | [Judge quickstart](docs/judges/quickstart.md) | [Inspect the public workflow runs](docs/judges/public-workflow.md) | [Support-queue example](examples/support-queue/README.md) | [Marketplace submission and release](docs/marketplace/release.md)

A check passed yesterday. Does it still cover the requirement you are reviewing today? Review Ledger compares the revision a check covered with the revision under review. Change the requirement and the same passing result becomes stale.

The [public website](https://jira-review-ledger.vercel.app/) is generated from [Kelft source](landing/README.md) using the public alpha.3 compiler.

Judges can [follow the installation quickstart](docs/judges/quickstart.md) and [compare the tested judge build with the Marketplace candidate](docs/marketplace/release.md).

Teams can review one commit against designated GitHub Actions jobs within or across workflows, using an All or Any policy. See the [GitHub Actions connection and pilot guide](GITHUB-ACTIONS.md).

To build a separate Jira app, start with the [standalone Kelft issue panel](examples/issue-key/README.md). It registers under its own Forge app ID and reads the current issue key from authenticated resolver context. Review Ledger pins [@evmlord/kelft-forge-binding 0.2.1](packages/kelft-forge). The starter includes the same npm archive and locks its integrity for offline package verification.

Run the standalone Kelft reviewer below without an Atlassian account. The Jira panel sends a labeled demo revision through Forge Remote to the same reviewer. The approved requirements are in [ReviewLedger.kelft](ReviewLedger.kelft). The [Phase 1 setup and evidence](PHASE-1.md) cover local verification, Linux prerequisites, and both results observed on a real Jira issue.

The [Phase 2 workflow](PHASE-2.md) replaces the panel's demo inputs with an issue-scoped ordering requirement, reproducible native task-filter checks, and explicit human acceptance. It includes local verification commands and the live permission and history scenarios.

## Install the public compiler

Use **Kelft v0.1.0-alpha.3**. The walkthrough below uses Windows x64, PowerShell, and the GitHub CLI (`gh`) for download and attestation verification. Native development uses the extracted compiler directly. Published archives also cover macOS and Linux on x86-64 and ARM64. See the [release assets](https://github.com/kelftlang/kelft/releases/tag/v0.1.0-alpha.3) and the [host prerequisites](https://github.com/kelftlang/kelft/blob/v0.1.0-alpha.3/docs/install.md).

Run this in PowerShell. It creates a fresh tool directory and adds Kelft to the current shell's PATH.

```powershell
$tools = Join-Path $env:TEMP ('review-ledger-kelft-' + [guid]::NewGuid())
New-Item -ItemType Directory $tools | Out-Null
Push-Location $tools
try {
    $package = 'kelft-v0.1.0-alpha.3-windows-x86_64.zip'
    gh release download v0.1.0-alpha.3 --repo kelftlang/kelft --pattern $package --pattern SHA256SUMS --pattern attestations.json
    if ($LASTEXITCODE) { throw 'Release download failed' }

    foreach ($file in @('SHA256SUMS', $package)) {
        gh attestation verify $file --bundle attestations.json --repo kelftlang/kelft --signer-workflow kelftlang/kelft/.github/workflows/release.yml
        if ($LASTEXITCODE) { throw "Attestation failed for $file" }
    }
    $digest = (Get-FileHash $package -Algorithm SHA256).Hash.ToLowerInvariant()
    if (-not (Select-String -Path SHA256SUMS -SimpleMatch "$digest  $package")) {
        throw 'Package checksum mismatch'
    }
    Expand-Archive -LiteralPath $package -DestinationPath $tools
    $env:Path = (Join-Path $tools 'bin') + ';' + $env:Path
} finally {
    Pop-Location
}
kelft version
kelft doctor --json
kelft capabilities --json
```

## Run your first review

From the repository root in the same shell:

```powershell
kelft check review.kelft --json
New-Item -ItemType Directory -Force build | Out-Null
kelft build review.kelft -o build/review.exe
kelft run review.kelft --project-root . -- rev-1 rev-1 pass
```

Expected output from the last command:

```json
{"status":"current","reason":"The check passed for the current requirement revision."}
```

Suppose the requirement changes from preserving the original order to showing the newest item first. Give it a new revision and keep the original check result:

```powershell
kelft run review.kelft --project-root . -- rev-2 rev-1 pass
```

```json
{"status":"stale","reason":"The check covered a different requirement revision."}
```

Use `kelft run` for brokered native execution. On Linux and macOS, create the build directory with `mkdir -p build` and use `-o build/review`.

## Review inputs and decisions

The three arguments after `--` are the current revision, the checked revision, and the recorded outcome. Revision IDs are opaque, case-sensitive strings. Use a new ID whenever the requirement changes. The single dash is reserved for absent evidence.

| Arguments | Status | Meaning |
| --- | --- | --- |
| `rev-1 rev-1 pass` | `current` | The recorded check passed for this revision. A reviewer still owns the approval decision. |
| `rev-2 rev-1 pass` | `stale` | The check covered a different revision. A failure on a different revision is stale as well. |
| `rev-2 rev-2 fail` | `failed` | The recorded check failed for the current revision. |
| `rev-2 - missing` | `missing` | There is no recorded result to review. |

All four decisions exit with status 0 and write one JSON object to stdout. Invalid arguments produce usage guidance on stderr and exit with status 2. Callers must inspect the JSON status to decide what to show the reviewer. This CLI evaluates the evidence supplied by its caller. Running the underlying check, retrieving trusted revision IDs, and recording a human decision belong to the integrating application.

## Verify the examples

With PowerShell and the public compiler on PATH, run the focused integration checks:

```powershell
./test-review.ps1
```

The script exercises all four decisions, a failed check on an older revision, and malformed input. The invalid-input cases print usage guidance. A successful run ends with `All review cases passed.`

The native check, build, and example runs were exercised on Windows x64 using the published Kelft archive in an isolated project directory. The Linux and macOS commands are based on the upstream installation guide.

## Build and rehearse the Kelft issue-panel action

The ordering example's **Review evidence** button sends a Kelft-authored event to its authenticated Forge resolver, which executes the compiled Kelft transition. The Forge resolver reads the issue's saved evidence and calls the native classification handler. Kelft chooses the displayed status and reason. Deploy the remote adapter together with all four native source files, including `classify-http.kelft`.

From the repository root, use Node 24.22.1, pnpm 9.15.9, Git, tar, and the public Kelft executable installed above. The build extracts the Wasm emitter and JSON library from the pinned alpha.3 Git tree. Its Kelft build driver grants read access to a temporary build tree and write access to its output directory.

```powershell
New-Item -ItemType Directory -Force build | Out-Null
git clone --filter=blob:none --single-branch --depth=1 --branch v0.1.0-alpha.3 --no-checkout https://github.com/kelftlang/kelft.git build/kelft
$env:KELFT_BIN = (Get-Command kelft).Source
pnpm --dir forge install --frozen-lockfile
pnpm --dir forge build
pnpm --dir remote install --frozen-lockfile
$env:REVIEW_PANEL_WASM = (Resolve-Path forge/static/review.wasm).Path
node --test remote/server.test.js forge/test/ledger.test.mjs forge/test/github.test.mjs forge/test/rules.test.mjs
```

Set `KELFT_SOURCE` to reuse an existing public compiler Git checkout. The build selects commit `34d01441faf7d6b2b7025ace128f674120fb3f72` irrespective of that checkout's current branch. The integration suite uses a locally signed invocation token and compares the panel's rendered decision with the standalone CLI before and after a revision change. An installed Jira run also requires a reachable reviewer, an authenticated Forge development environment, and issue access for the invoking Jira user. The installed browser panel applies rendering commands from the resolver under the existing Forge content policy.

The build stages the standalone rules and their public JSON library together. With PowerShell 7.3 or later, replay an eligibility decision directly from that directory:

```powershell
$stage = Get-ChildItem build -Directory -Filter 'review-browser-*' | Sort-Object CreationTime -Descending | Select-Object -First 1
Push-Location $stage.FullName
try {
  $event = '{"event":{"type":"acceptance","data":{"authorized":true,"selected":"rev-1","reviewed":"rev-1","eligible":true}}}'
  & $env:KELFT_BIN run review-rules.kelft --project-root . -- $event
} finally { Pop-Location }
```

The returned state contains `disposition: "approved"` and the reason `The reviewed evidence satisfies the effective policy.` Jira supplies the authenticated facts, refreshes provider evidence and performs conditional writes. The local example exercises the decision without recording an acceptance.

## Deploy the reviewer on Ubuntu or Vercel

Forge calls four JSON endpoints: `POST /review`, `/classify`, `/ordering` and `/policy`. Both hosts verify the Forge Invocation Token against Atlassian's signing keys and the registered app ARI. Ubuntu runs Kelft natively. Vercel runs the same programs compiled to WASI WebAssembly. Jira stores the review records through Forge. The reviewer itself is stateless.

### Ubuntu 24.04 VPS

Start from a checkout at `/opt/review-ledger`. Install Node 24, pnpm 9.15.9, bubblewrap, and Caddy. Create a dedicated service account and install the verified public Linux Kelft alpha.3 release in its home directory. Use the architecture matching the host. The example uses an x86-64 VPS and assumes Node is at `/usr/bin/node`; adjust the service's `ExecStart` for another installation. [Public Kelft installation guide](https://github.com/kelftlang/kelft/blob/v0.1.0-alpha.3/docs/install.md)

From the checkout, prepare the dependencies and a small source directory for the broker:

```bash
sudo useradd --system --create-home --home-dir /var/lib/reviewledger --shell /usr/sbin/nologin reviewledger
pnpm --dir remote install --prod --frozen-lockfile
sudo install -d -o reviewledger -g reviewledger /var/lib/reviewledger/programs
sudo install -m 0644 review.kelft classify-http.kelft ordering.kelft policy.kelft /var/lib/reviewledger/programs/
```

With the extracted release at `/var/lib/reviewledger/kelft`, verify the service user can run a program. The expected decision is `stale`. The alpha requires unprivileged user namespaces and specific host-library versions; a host update can cause the broker to reject execution. The WSL rehearsal used a process-local wrapper to provide the release's pinned libraries. [Ubuntu compatibility and recovery notes](PHASE-2.md#recovering-the-wsl-development-reviewer)

```bash
sudo -u reviewledger bwrap --unshare-user --ro-bind / / /bin/true
sudo -u reviewledger /var/lib/reviewledger/kelft/bin/kelft doctor --json
sudo -u reviewledger sh -c 'cd /var/lib/reviewledger/programs && /var/lib/reviewledger/kelft/bin/kelft run review.kelft --project-root . -- newest original pass'
```

Create `/etc/review-ledger.env` with these values, substituting your app ARI and the verified compiler or wrapper path:

```ini
REVIEW_LEDGER_APP_ID=ari:cloud:ecosystem::app/<your-app-uuid>
KELFT_BIN=/var/lib/reviewledger/kelft/bin/kelft
REVIEW_PROJECT=/var/lib/reviewledger/programs
REVIEW_LEDGER_PORT=8787
```

```bash
sudo install -m 0644 remote/deploy/review-ledger.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now review-ledger
curl -i -X POST http://127.0.0.1:8787/classify
```

The unsigned probe should return HTTP 401 and `{"error":"unauthorized"}`. Point your reviewer hostname's DNS at the VPS, allow inbound TCP 80/443, and add the supplied site block to your Caddy configuration with your hostname. Validate with `sudo caddy validate --config /etc/caddy/Caddyfile` and reload with `sudo systemctl reload caddy`. Repeat the probe over HTTPS. On updates, install all four Kelft sources together, restart the service, and verify a signed review. [Service unit](remote/deploy/review-ledger.service) · [Caddy site block](remote/deploy/Caddyfile)

### Vercel serverless

1. Push a revision containing the deployment files and all four `remote/wasm/*.wasm` modules. Import the repository in Vercel. Set **Root Directory** to **`remote`**, **Framework Preset** to **Other**, and **Node.js Version** to **24.x**. For a reviewer serving Jira development from `dev`, select `dev` as this Vercel project's production branch.
2. Set **`REVIEW_LEDGER_APP_ID`** to the registered Forge app ARI for the target deployment environment. Use the repository settings for the build and output directory. Vercel installs `jose` and packages the precompiled programs with the Node function. Compilation credentials and a Kelft toolchain are unnecessary on the service.
3. Deploy. Use the project's stable HTTPS domain. Ensure Forge can reach that domain without a Vercel login. Probe it with `curl -i -X POST https://YOUR-PROJECT.vercel.app/classify` and confirm the **reviewer's JSON 401** body above. An HTML sign-in page indicates deployment protection intercepted the request. [Function configuration](remote/vercel.json) · [Vercel Node runtime](https://vercel.com/docs/functions/runtimes/node-js)

To regenerate the four Wasm assets after editing Kelft, run the public compiler setup and `pnpm --dir forge build` from the build rehearsal above. Include the regenerated files with the source change. To verify both HTTP backends from a checkout with the public compiler configured, run `pnpm --dir remote install --frozen-lockfile` and `node --test --test-concurrency=1 remote/hosting.test.js remote/server.test.js`. Set `KELFT_BIN` to an absolute executable path for the native comparison and `REVIEW_PANEL_WASM` to the built panel module for the panel rehearsal.

### Connect either host to Forge development

Record the current reviewer URL for rollback. In the shell used for Forge, export the registered `REVIEW_LEDGER_APP_ID` and the new HTTPS origin as `REVIEW_LEDGER_REMOTE_URL`. Build the panel using the steps above and deploy:

```bash
pnpm --dir forge exec forge deploy --environment development
pnpm --dir forge exec forge install --upgrade --environment development --product Jira --site YOUR-SITE.atlassian.net
```

Review any remote-origin change shown by Forge. Open an issue and click **Review evidence** to exercise a real signed request. For this project's rehearsal, KAN-6 should show stale for the original-order run and KAN-5 should retain the Any decision with current, failed, current. On another site use equivalent fixtures. If either check fails, restore the previous origin, redeploy and apply the installation upgrade before decommissioning either host.

Local verification on December 10, 2026 used Ubuntu 24.04 on WSL2 and Node 24. A separate native service restarted, rejected unsigned requests and returned the expected stale decision using a rehearsal signing key. Vercel's Node builder packaged the same public-alpha programs and its local artifact returned signed HTTP 200 responses for all four routes. On December 10, Forge development 8.0.0 was installed on `review-ledger-dev.atlassian.net` with `https://jira-review-ledger.vercel.app` as its reviewer origin. The installed **Review evidence** action on KAN-6 returned stale for run `939235e6-633f-4aa8-85bb-46052cc17c7c`. Refreshing KAN-5 returned an eligible Any decision for commit `7f75420505cf69cd2a0aa1a8fe2ba54f019430be`; the current, failed, current states matched its saved acceptance history.

The temporary Cloudflare rollback tunnel was retired on December 10, 2026. A fresh **Review evidence** request on KAN-6 returned the same stale decision after shutdown. The Ubuntu VPS instructions above remain available for independent deployments.

## Explain a review in Jira or Rovo Studio

On a Jira issue, open **Review Ledger**. Choose **Explain this review** beside the GitHub team review or inside the ordering quickstart. Ask “Which revision did the check cover?” Acceptance Reviewer retrieves the decision as the current Jira user. For a GitHub commit preview, the panel includes the displayed SHA in its prompt.

On each judge installation, open Rovo Studio, create a separate agent named **Review evidence verifier**, and add the **Read acceptance review** tool from Review Ledger. Give the agent this instruction and enable it for the test audience:

> For each request, call Read acceptance review with the Jira issue key and the requested workflow (ordering or github). Report the decision, relevant run and checked and current revisions. For a GitHub policy review list the policy, eligibility and individual check states. If retrieval fails, report that. Refer acceptance requests to the human reviewer in Jira.

Open a fresh conversation with that agent and supply the issue key and workflow explicitly. Studio setup is per installation. External MCP client access is optional and is configured separately by a site administrator. [Forge Rovo MCP documentation](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/)

### Rehearse judge access on a fresh Jira site

[Install Review Ledger Judge for Jira](https://developer.atlassian.com/console/install/f5d70f0e-ee23-4c1d-8e94-d0481053c3e0?signature=AYABeP8WMBsloV6Z52FkG4gZwWsAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBdkkhkysg39c3wdi48pFqeAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCCNwvHlkDMI6iPGmgIBEIA7u%2BCsLcJR6MbjgA1EsbKR%2BF9SKlO3klnMfLte5KBFpzATuaShxgl3O01uL3FbScp5xso2sZ6MfWC56d0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGSwTLnKQfsk9PP2sQ9QRgeAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM6cW9VM9%2Buma5L4cIAgEQgDsVJbbwedJlfOMGMtaWPFPICjdSEeiqqVAfUY77uE4enbEnB3p8Lo%2FgkGRDQTo75IrGX9fv3apVWb3L9gAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbpfBG%2BoK%2BWBWw6mW3XNUrMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxzjXovatl14JHynIQCARCAO%2BAlRIi4YPqO2JH7%2BdNfk8nyJWh7FXrPCOMhPxqN4OSuGKlvHvSv0n0j97dIAv0zlSKC0oupcH3eBc5EAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPc8Qc6X8QN6iKvAd%2FO8dIz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJufLkO5PSaTjWamw7rxTbE6Mi3abGW1CfBKUaUQUtnMv727zcHsWCQFsSJneBTkicHJuknzMsO9i7q0jt5TA7dZ8M%3D&product=jira). A Jira site administrator can use this link to install the free judge app. [Privacy policy](PRIVACY.md).

For installation and a first review, follow the [judge quickstart](docs/judges/quickstart.md).

### Maintainer distribution rehearsal

1. Build the judge app and Marketplace candidate from the same commit using the build instructions above. Register a separate unlicensed Forge app identity for the judge build. Set the reviewer service's optional `REVIEW_LEDGER_JUDGE_APP_ID` to that registered ARI alongside the primary `REVIEW_LEDGER_APP_ID` and redeploy the service. When deploying the judge Forge manifest, set its `REVIEW_LEDGER_APP_ID` to the judge ARI and its remote URL to that reviewer.
2. Deploy the judge identity to its Forge production environment. Enable sharing in its developer console and give the installation link to the test site's administrator. Install on the fresh Jira site, enable Rovo for the test users, then configure the Studio agent above.
3. On a disposable issue use the ordering quickstart to save original ordering and run the original-order implementation. Capture the panel and both agents reporting current for the same run. Change only the requirement to newest first and ask both agents again. Capture stale, both revisions and the original run ID. Confirm the acceptance history is unchanged.
4. Ask a user lacking access to that issue to retrieve it by key in Studio. Repeat with an unknown key. Neither response should disclose review facts. On each installation create an issue with the same key and distinguishable evidence. Check each panel and both agents return only the local installation's evidence. Save the issue keys, test roles, app versions and results with the rehearsal record.

On December 10, 2026, the KAN-6 development rehearsal used the installed Acceptance Reviewer and a separately configured Studio agent, Review evidence verifier. The panel and both agents reported current when the checked and required revisions were both original. After the requirement changed to newest, all three reported stale for the same passing run, 939235e6-633f-4aa8-85bb-46052cc17c7c. The displayed acceptance history stayed empty. Development version 8.7.0 also clarified that the tool does not read human approval history, which the installed agent confirmed. The Studio agent declined an approval request for an unknown issue and returned no review facts for that issue. On the separate judge site, an ordinary Jira user opened KAN-1 and obtained the ordering decision (missing evidence) through Acceptance Reviewer. Jira denied the same user access to LRQ-1 in a private space. The agent action also failed at the invoking-user Jira access check. Under that same account, a separate Studio verifier draft using the installed MCP tool returned missing for KAN-1 and a generic access failure for LRQ-1 without returning any review facts. This rehearsal used the development app identity. On December 10, the development app on both sites reviewed KAN-1. The original development site retained its current newest-first run (e0761cf6-4a33-4a04-819b-b09394a72a1c). The judge site ran the original-order check (83cf5e5c-02e2-4082-a47d-e31f3dd52ada), then changed its requirement to newest-first. Only the judge-site decision became stale. The panels and Acceptance Reviewer returned their respective local run IDs. This verifies installation isolation for the development app.

On December 10, 2026, a site administrator installed Review Ledger Judge 2.0.0 on review-ledger-judge.atlassian.net through the public installation link above. On KAN-1, the production panel initially reported missing evidence. The administrator ran the original-order check once. The panel, Acceptance Reviewer, and the tester's Studio verifier all reported **Current** for run `6fe7580f-ab40-4dd7-9055-9a9b295854f1`. After the administrator changed only the requirement to newest first, all three reported **Stale** for that same passing run. It had checked the original ordering. The panel's acceptance history was empty.

The ordinary tester's Studio verifier draft used the **Read acceptance review** tool from **Review Ledger Judge**. In the same tester session, Jira denied direct access to private issue LRQ-1. Acceptance Reviewer and the Studio verifier returned an access failure without disclosing any review facts. The Studio verifier also returned an access failure for the unknown key LRQ-999999.

On December 10, 2026, Review Ledger Judge 3.4.0 displayed a Teamwork Graph link from KAN-1 to the private LRQ-1 issue. The panel, Acceptance Reviewer and the independent Studio verifier showed the administrator the linked issue and its title. All three showed the ordinary tester no related work while preserving the same stale decision for run `6fe7580f-ab40-4dd7-9055-9a9b295854f1`. The tester's direct Studio request for LRQ-1 was denied. On the newly created unlinked KAN-3, Studio returned no related work and missing evidence. The graph error path was exercised live during query integration and in automated tests. [Public Kelft change workflow and graph setup](related-work/README.md)
