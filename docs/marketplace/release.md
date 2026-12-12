# Judge installation and Marketplace candidate

Atlassian received the free **Review Ledger for Jira 4.0.0** listing on December 11, 2026. The Marketplace dashboard shows **pending approval**. Use [Marketplace review ticket ECOHELP-196451](https://ecosystem.atlassian.net/browse/ECOHELP-196451) as the submission evidence and the [judge installation instructions](../../README.md#rehearse-judge-access-on-a-fresh-jira-site) to test the app during review.

### Judge-readiness update

On December 12, 2026, both production identities were deployed as **4.2.0** from [0ebad39](https://github.com/EVMlord/jira-review-ledger/commit/0ebad39d468ccff893e9f1a7e5a37859a88ae357f504d0fc592442c1ef0eb9c7), using the same build. Full 40- or 64-character commit IDs are accepted by the Kelft form, Forge resolver and signed reviewer HTTP boundary. The implementation selector label clarifies that it controls the next execution. No new permission scopes were added. [Build fingerprints](judge-readiness-build-digests.json).

The public alpha.3 build and 35 Forge/example tests passed locally, as did the expanded native/Wasm hosting tests. Vercel production was rebuilt with production environment variables and verified through a signed Jira import. On the judge site's KAN-5, [public run 48953891049](https://github.com/EVMlord/jira-review-ledger/actions/runs/48953891049) supplied two successful checks for the exact 64-character baseline commit. Both changed from Current to Stale when the criterion changed to newest-first, without changing the run. Acceptance Reviewer and the independent Studio verifier returned that same run and the differing revisions. The authorized reviewer opened the related support finding; the restricted tester retained core evidence access without the private link.

The [public workflow rehearsal](../judges/public-workflow.md) subsequently imported the ordering failure and corrected run, recorded human acceptance, and verified the saved snapshot after reloading Jira. The replacement video remains under review.

On December 12, both production distributions were deployed as **4.5.0** with the same Graph adapter changes and a combined incoming/outgoing traversal registered separately for each app. The earlier KAN-5 gap was directional: Graph stored `LRQ-1 -> KAN-5`, whereas the old query followed only outgoing links. The judge panel now displays LRQ-1 for the authorized reviewer and opens its full synthetic QA finding. The restricted tester sees no related work while retaining the two current checks for run `48957662072`. Nine Graph tests and the then-current 43-test Forge suite passed.

Both distributions subsequently received **4.6.0**, followed by **4.7.0** with the GitHub request-routing correction, built from the same local source and assets, adding the personal GitHub browser and the owner-accepted Kelft gate. The approved proposal hash, public alpha.3 rebuild and 13 provider-offline fixture results are documented in [github-browser](../../github-browser/README.md). All 48 Forge tests and eight headless browser checks passed; Forge lint reported no issues. The judge panel loaded the new controls and started the user-scoped device flow. The installed check exposed a workflow-field collision; 4.7.0 separates the selection fact from the protected GitHub routing discriminator and adds a regression test. The live picker now reaches its authentication check. The fresh device approval completed successfully. On judge KAN-5, the picker discovered EVMlord and EVMlord/jira-review-ledger, selected trusted branch dev and the full 64-character commit `ff2b0233247f6b827588d760ab2ac27224ad18c59ec7ad3e86a07f7e00c1216c`, and saved that exact selection. Workflow support-queue.yml exposed run `48957662072` attempt 1 and both Support queue integrity and Support queue ordering. Adding an observed job enabled the Kelft configuration gate; the draft was cleared without saving settings or recording acceptance. Both production apps subsequently received **4.8.0**, adding Copy code with a blocked-clipboard selection fallback. Twelve headless browser checks passed, including copy success, fallback and clearing the code after authorization. The deployed implementation is committed as [5471a44](https://github.com/EVMlord/jira-review-ledger/commit/5471a44289ace5f44193ae061865fcb182b0888e4da019ea359de05489a5da65). [Content fingerprints](github-browser-build-digests.json) identify the original 4.8.0 deployment; [release PR #10](https://github.com/EVMlord/jira-review-ledger/pull/10) tracks public-toolchain CI and clean-checkout verification before merge. The owner-approved [privacy policy v1.3](../../PRIVACY.md) documents the personal browsing session and its expiry. Marketplace approval and public video publication remain separate.

[Follow-up CI 48956920713](https://github.com/EVMlord/jira-review-ledger/actions/runs/48956920713) passed on Windows, macOS and Ubuntu. The Ubuntu guest now includes the support-queue fixtures and ran 47 tests successfully. Its timed native preflight took 15.695 seconds. The production 18-second request deadline was unchanged; an earlier run exceeded that deadline, so this is not a guarantee of cold-start latency on every host. Marketplace submission receipt above refers to the submitted 4.0.0 listing; deployment alone is not Marketplace approval.

### Privacy reporting release

The Marketplace candidate and judge app were both deployed as **Forge production 4.0.0** from [6364d6f](https://github.com/EVMlord/jira-review-ledger/commit/6364d6f3c493326d8026d65361bf91e7dcc7128ea7bf8f28c7ef870bf64c6e00). The [release fingerprints](privacy-build-digests.json) cover the panel, resolver, reporting job, manifest and reviewer modules. Existing installations must approve the additional `report:personal-data` permission to receive this major version. The development installation exercised Atlassian’s reserved active and closed test accounts.

Both 4.0.0 installations on the judge site were upgraded to approve the reporting scope. On December 11, 2026, Atlassian acknowledged one account and returned zero updates in each installation's separate scheduled report. The candidate acknowledgement was at 17:39 UTC and the judge acknowledgement at 17:42 UTC. No real account closure was needed. Reloading KAN-1 after the upgrades showed each installation's original stale run, identified in the table below.

The pilot development job passed Atlassian's reserved-account probe and completed its reporting cycle. Local verification passed 29 Forge tests and 12 remote HTTP and native/Wasm tests. The synthetic erasure test preserved the decision, revision, evidence and time while removing the closed reviewer's identifier.

### Previous judge rehearsal

The preceding rehearsal used one build of [d954bfd](https://github.com/EVMlord/jira-review-ledger/commit/d954bfd28f41116fd26efcc5e701f5c7d06c222d1948c015088047bb24f4a311). The [listing materials](listing.md) and [privacy policy](../../PRIVACY.md) describe the current release.

| Production distribution | Forge app ID | Forge version | Passing run on KAN-1 |
|---|---|---|---|
| Review Ledger for Jira (Marketplace candidate) | `3c2506fb-cb89-47ee-8aaf-3acb1f0da9a7` | 3.1.0 | `eb9d6ff7-3805-44ee-8528-e36f66c69112` |
| Review Ledger Judge (shareable installation) | `f5d70f0e-ee23-4c1d-8e94-d0481053c3e0` | 3.6.0 | `6fe7580f-ab40-4dd7-9055-9a9b295854f1` |

### What the installations share

The panel, resolver, agent, MCP tool and permission scopes came from the same checkout and build directory. Both use the [same graph query](../../related-work/linked-issues.cypher), registered separately for each app, and the same HTTPS reviewer at `jira-review-ledger.vercel.app`. At rehearsal that alias served Vercel deployment `jira-review-ledger-erxhtag7z-evmlords-projects.vercel.app` from the revision above. The [build digest record](build-digests.json) lists SHA-256 fingerprints of the local inputs and generated files before deployment. Forge assigns each app its own identity, version history and installation storage.

### What the live rehearsal verified

On the judge site, each production panel classified its own passing run on KAN-1 as Current for the original requirement and Stale for the revised requirement. The run IDs in the table stayed the same across the criterion change. Neither installation gained an acceptance record.

An authorized reviewer saw the related private issue LRQ-1 in both panels. Acceptance Reviewer identified the corresponding installation’s run and linked issue. An ordinary tester could still review KAN-1 in each panel and saw no related work. The independent Rovo Studio verifier, connected to each production MCP tool in turn, returned that installation’s stale run and withheld the private issue.

These results cover the Rovo agent, Atlassian MCP and Teamwork Graph bonus demonstrations. The Marketplace review ticket above supplies the evidence for the fourth bonus category. [Codegeist rules](https://codegeist2026.devpost.com/rules)
