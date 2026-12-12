# Generate and review the linked-work presenter

Install the [public alpha.3 Windows x64 compiler](../README.md#install-the-public-compiler) and authenticate the native Codex CLI. Run the commands below from this directory. The caller supplies one permission-filtered state. The Forge adapter is responsible for retrieving links visible to the invoking user.

Copy config.json to config.local.json. In the copy, set adapter.model to the exact model available to your account and adapter.executable to the full path of the native codex executable. Set adapter.subscriptionConfirmed to true only after confirming coverage. Keep the registered checks and policy unchanged.

```powershell
kelft synth related-work.kelft --config config.local.json
kelft review <proposal-directory>
```

Replace the directory placeholder with the directory printed by synthesis. Review the entire proposed Core file, the changed paths and each registered fixture result. The visible case expects “Linked work”, the empty case expects “No related work to show.” and the failure case expects “Related work is unavailable.” Each line ends with a newline. A pending review can return exit code 2.

The owner personally runs the following command using the full hash printed by review. It identifies the staged proposal being rechecked and applied. It is separate from the compiler archive checksum and the eventual executable digest.

```powershell
kelft accept <proposal-directory> --hash <review-hash>
```

After acceptance, disconnect the build shell from the provider. Rebuild and replay the cases in a fresh directory containing the accepted project files, using the public compiler on PATH. Copy the two Kelft files, fixtures, policy, .kelft acceptance records and the exact config.local.json from acceptance. Alpha.3 verifies the named config even with the provider offline. Keep the private proposal directory in the original workspace. On Windows the rehearsal reproduced executable SHA-256 d745e0ee8468ca38ee43c840fa81834eaf2f062a0421baaa30ad29f9f20c5070 and passed all three fixtures.

```powershell
kelft build related-work.kelft -o related-work.exe
if ($LASTEXITCODE) { throw 'Build failed' }
foreach ($fixture in Get-ChildItem fixtures/*.json) {
    $case = Get-Content $fixture.FullName -Raw | ConvertFrom-Json
    $state = $case.args[0]
    $output = & kelft run related-work.kelft --project-root . -- $state
    if ($LASTEXITCODE -ne $case.exit -or (($output -join "`n") + "`n") -cne $case.stdout) {
        throw "Unexpected result for $state"
    }
}
Get-FileHash related-work.exe -Algorithm SHA256
```

## Connect Jira linked work

Register the parameterized traversal in linked-issues.cypher in Atlassian Teamwork Graph Labs. Choose the app that will execute it, name the query review-ledger-linked-issues and select Entity ID (ARI) for the id parameter. Set REVIEW_LEDGER_LINK_QUERY in the matching Forge environment to the returned key, deploy, and upgrade the Jira installation for the read:graph:issue:jira scope. Register separately for the judge app and the primary app.

The traversal includes both incoming and outgoing links using two directed matches joined with `UNION`. Do not replace it with an outgoing-only traversal: a Jira "relates to" link can be stored in either direction. On December 12, Graph Labs showed `KAN-1 -> LRQ-1` and `LRQ-1 -> KAN-5`; the former query therefore returned the private finding for KAN-1 but no rows for KAN-5. The combined traversal preserves both. Re-register the changed query and redeploy after updating its environment key; changing the local Cypher file alone does not update a persisted query.

The adapter logs counts only (pages, rows and filtering categories). It validates the returned tenant ARI and the browser origin from authenticated Jira `serverInfo.baseUrl`. A REST `self` URL may use `api.atlassian.com` and must not be used as the browser origin. Jira REST supplies that origin only; related-work records still come exclusively from the permission-checked Graph query.

Create a "relates to" link from the reviewed issue to another Jira issue. Open the Review Ledger panel and refresh related work. The Forge build executes the accepted Kelft presenter for each of its three inputs and packages the resulting labels. At runtime the Forge resolver requests the saved traversal as the invoking user. Only visible same-site issues can appear. Check both the panel and the agents with an ordinary user as well as a reviewer with access to the linked issue.
To reproduce the accepted executable without any authoring configuration or acceptance ledger, copy only related-work-core.kelft into a fresh directory. Run `kelft build related-work-core.kelft -o presenter.exe` and `kelft run related-work-core.kelft --project-root . -- visible`. Repeat with empty and unavailable. The reviewed Windows executable digest above is the expected result for the verified alpha.3 release on the rehearsal host.

The owner accepted proposal sha256:9e3d378d85695fe651ef50e5896123454658afaec27ade917a30c2c76355b511.
