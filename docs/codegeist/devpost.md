# Review Ledger for Jira

Submission draft. The owner approved and uploaded the 3:40 Echo review cut on December 12, 2026. [Watch the demonstration](https://youtu.be/2LxfYKuOrR8). The live Devpost draft now contains the saved pitch, story, technology tags, repository link and video URL. Additional-info fields and final submission remain pending.

**Category** · Apps for Software Teams

**Elevator pitch** · See which Jira requirement a passing check actually tested. Ask Rovo what changed, inspect the run, and record the evidence a human reviewer accepted.

## What it does

A developer gets a green build. Before review, the product owner changes the acceptance criterion. The run is still green. Can the reviewer sign off?

Review Ledger puts the criterion revision, checked revision and run in the Jira issue. In the public support-queue example, GitHub passes the source-order tests. Change the criterion to newest-first and that same passing run becomes stale. Updating the tests exposes the old implementation's ordering failure while integrity still passes. The corrected implementation passes both designated jobs. An authorized human records acceptance and reopens the exact evidence snapshot later.

For GitHub Actions, a team designates jobs across workflows and selects a policy. All requires every designated check to have a current pass for the selected commit. Any is available only when one designated current pass is sufficient under the team's agreed policy; it retains failures visibly rather than hiding them. Human acceptance records the criterion, commit, policy and observed checks.

A CI link identifies a run. Review Ledger also records which requirement revision that run checked and which evidence a human accepted. A later requirement edit can therefore invalidate a passing result without rewriting the original run or acceptance history.

## How we built it

The current rehearsal follows KAN-5 using three inspectable public GitHub runs: baseline 48953891049, ordering failure 48957474415, and corrected run 48957662072. The panel and both agents identify the baseline's revision mismatch. Reloading Jira preserves the corrected run and commit in human acceptance history. [Public workflow evidence](https://github.com/EVMlord/jira-review-ledger/blob/main/docs/judges/public-workflow.md).

**Recording verification:** the owner approved the replacement Echo recording on December 12, 2026. The KAN-5 Graph discrepancy is resolved: the combined traversal includes incoming and outgoing links. The authorized reviewer opens the private synthetic finding from Review Ledger; the restricted tester sees no private link and retains core evidence access. This is a maintainer-run synthetic example, not independent customer validation. The recording uses OpenAI Echo narration and privacy masks. The approved export is identified in the release record. The [YouTube video](https://youtu.be/2LxfYKuOrR8) plays while signed out, runs 3:40 and offers 1080p HD and an English (United States) subtitle track. A full synchronization check of the uploaded subtitle track remains pending.

Atlassian Forge hosts the Jira issue panel, checks the invoking user's access, invokes the signed reviewer and stores each installation's review history. Kelft evaluates the evidence and policy. The hosted reviewer runs Kelft-generated WebAssembly on Vercel. Developers can replay the decisions using the public Kelft compiler. A conditional storage write prevents a concurrent criterion edit or newer run from silently turning an outdated review into a recorded acceptance.

## Bonus entries

| Bonus | What a judge can verify |
|---|---|
| Best Agents | Open **Explain this review** in the GitHub review or included ordering example. Acceptance Reviewer invokes a read-only Forge action and cites the checked revision, current revision and evidence ID. Compare those with the panel. |
| Atlassian MCP | Add **Read acceptance review** to a separate Rovo Studio agent. Give it the same issue key and workflow. It retrieves the same installation's decision through the app's `rovo:mcp` module. |
| Teamwork Graph integration | Link two Jira issues and refresh **Related work**. A saved graph traversal retrieves linked work as the invoking user. A user who can see only the reviewed issue can still review its evidence. |
| Marketplace | The free Marketplace candidate and shareable judge app both run production 4.8.0, with verified source merged at `af90106`. Marketplace now records 4.8.0 as build 4000010, pending approval with Private visibility; the original receipt was for 4.0.0. The Forge security questionnaire was submitted successfully. Partner verification and the public privacy/security disclosures remain in progress. This is a submission, not Marketplace approval. [Review ticket](https://ecosystem.atlassian.net/servicedesk/customer/portal/34/ECOHELP-196451) · [Release comparison](https://github.com/EVMlord/jira-review-ledger/blob/main/docs/marketplace/release.md) |

## Try it on your Jira site

Use the [judge quickstart](https://github.com/EVMlord/jira-review-ledger/blob/main/docs/judges/quickstart.md) for the complete installation, reviewer-role and permission-test instructions.

1. As a site administrator, [install Review Ledger Judge for Jira](https://developer.atlassian.com/console/install/f5d70f0e-ee23-4c1d-8e94-d0481053c3e0?signature=AYABeP8WMBsloV6Z52FkG4gZwWsAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBdkkhkysg39c3wdi48pFqeAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCCNwvHlkDMI6iPGmgIBEIA7u%2BCsLcJR6MbjgA1EsbKR%2BF9SKlO3klnMfLte5KBFpzATuaShxgl3O01uL3FbScp5xso2sZ6MfWC56d0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGSwTLnKQfsk9PP2sQ9QRgeAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM6cW9VM9%2Buma5L4cIAgEQgDsVJbbwedJlfOMGMtaWPFPICjdSEeiqqVAfUY77uE4enbEnB3p8Lo%2FgkGRDQTo75IrGX9fv3apVWb3L9gAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbpfBG%2BoK%2BWBWw6mW3XNUrMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxzjXovatl14JHynIQCARCAO%2BAlRIi4YPqO2JH7%2BdNfk8nyJWh7FXrPCOMhPxqN4OSuGKlvHvSv0n0j97dIAv0zlSKC0oupcH3eBc5EAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPc8Qc6X8QN6iKvAd%2FO8dIz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJufLkO5PSaTjWamw7rxTbE6Mi3abGW1CfBKUaUQUtnMv727zcHsWCQFsSJneBTkicHJuknzMsO9i7q0jt5TA7dZ8M%3D&product=jira). For the full rehearsal, see the [installation instructions](https://github.com/EVMlord/jira-review-ledger#rehearse-judge-access-on-a-fresh-jira-site). Choose your Jira Cloud site and approve the installation. Enable Rovo for the people trying the agents. The ordering example includes its test data.
2. Use a project where the demonstrator has Browse and Edit Issues. For sign-off, create the **Review Ledger Reviewer** project role and assign the intended human reviewer in that project. Open a new issue, open **Review Ledger** from the issue's app actions, and expand **Task filter quickstart and ordering history**.
3. Keep **Preserve original order** and **Original-order implementation (v1)**. Click **Run ordering check** and note the run ID. Select **Show newest first** and **Save requirement**. Verify that the previous run now reads **Stale**.
4. Click the ordering example's **Explain this review**. Ask which revision the run tested. For the independent MCP check, create a Rovo Studio agent on this installation, add **Read acceptance review**, and ask it to read the ordering review for your issue key. Compare the ID and revisions.
5. To see graph context, link the reviewed issue to a second issue using **relates to**. Refresh **Related work**. Repeat as a user who can browse the first issue but lacks access to the second.
6. Run v1 against newest first. Compare expected and observed order. Select **Requirement-aware implementation (v2)** and run again. As the assigned reviewer, click **Record acceptance** and reopen the issue to inspect its history.
7. For the optional team workflow, have a project admin connect an authorized GitHub App installation, specify the trusted repository, branch, workflows and jobs, then select a commit and verify its run URL. The [GitHub configuration and evidence guide](https://github.com/EVMlord/jira-review-ledger/blob/main/GITHUB-ACTIONS.md) covers manual import, dispatch and mixed results.

**Built with** · Atlassian Forge, Jira Cloud, Rovo, Atlassian MCP, Teamwork Graph, Kelft, WebAssembly, GitHub Actions and Vercel.

**Source and support** · [Public repository](https://github.com/EVMlord/jira-review-ledger) · [Support](https://github.com/EVMlord/jira-review-ledger/issues) · [Privacy](https://github.com/EVMlord/jira-review-ledger/blob/main/PRIVACY.md)
