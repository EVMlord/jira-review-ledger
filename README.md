# Review Ledger for Jira

A check passed yesterday. Does it still cover the requirement you are reviewing today? Review Ledger compares the revision a check covered with the revision under review. Change the requirement and the same passing result becomes stale.

Teams can review one commit against designated GitHub Actions jobs within or across workflows, using an All or Any policy. See the [GitHub Actions connection and pilot guide](GITHUB-ACTIONS.md).

Run the standalone Kelft reviewer below without an Atlassian account. The Jira panel sends a labeled demo revision through Forge Remote to the same reviewer. The approved requirements are in [ReviewLedger.kelft](ReviewLedger.kelft). The [Phase 1 setup and evidence](PHASE-1.md) cover local verification, Linux prerequisites, and both results observed on a real Jira issue.

The [Phase 2 workflow](PHASE-2.md) replaces the panel's demo inputs with an issue-scoped ordering requirement, reproducible native task-filter checks, and explicit human acceptance. It includes local verification commands and the live permission and history scenarios.

## Install the public compiler

Use **Kelft v0.1.0-alpha.2**. The walkthrough below uses Windows x64, PowerShell, and the GitHub CLI (`gh`) for download and attestation verification. Native development uses the extracted compiler directly. Published archives also cover macOS and Linux on x86-64 and ARM64. See the [release assets](https://github.com/kelftlang/kelft/releases/tag/v0.1.0-alpha.2) and the [host prerequisites](https://github.com/kelftlang/kelft/blob/v0.1.0-alpha.2/docs/install.md).

Run this in PowerShell. It creates a fresh tool directory and adds Kelft to the current shell's PATH.

```powershell
$tools = Join-Path $env:TEMP ('review-ledger-kelft-' + [guid]::NewGuid())
New-Item -ItemType Directory $tools | Out-Null
Push-Location $tools
try {
    $package = 'kelft-v0.1.0-alpha.2-windows-x86_64.zip'
    gh release download v0.1.0-alpha.2 --repo kelftlang/kelft --pattern $package --pattern SHA256SUMS --pattern attestations.json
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

From the repository root, use Node 24.22.1, pnpm 9.15.9, Git, tar, and the public Kelft executable installed above. The build extracts the Wasm emitter and JSON library from the pinned alpha.2 Git tree. Its Kelft build driver grants read access to a temporary build tree and write access to its output directory.

```powershell
New-Item -ItemType Directory -Force build | Out-Null
git clone --filter=blob:none --single-branch --depth=1 --branch v0.1.0-alpha.2 --no-checkout https://github.com/kelftlang/kelft.git build/kelft
$env:KELFT_BIN = (Get-Command kelft).Source
pnpm --dir forge install --frozen-lockfile
pnpm --dir forge build
pnpm --dir remote install --frozen-lockfile
$env:REVIEW_PANEL_WASM = (Resolve-Path forge/static/review.wasm).Path
node --test remote/server.test.js forge/test/ledger.test.mjs forge/test/github.test.mjs forge/test/rules.test.mjs
```

Set `KELFT_SOURCE` to reuse an existing public compiler Git checkout. The build selects commit `f567c21684362db37e0aa0a68e71e7614502c45a` irrespective of that checkout's current branch. The integration suite uses a locally signed invocation token and compares the panel's rendered decision with the standalone CLI before and after a revision change. An installed Jira run also requires a reachable reviewer, an authenticated Forge development environment, and issue access for the invoking Jira user. The installed browser panel applies rendering commands from the resolver under the existing Forge content policy.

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
