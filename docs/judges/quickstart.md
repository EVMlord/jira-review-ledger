# Judge quickstart

Review Ledger helps a release reviewer answer: **does this passing check cover the requirement I am approving now?**

[Install Review Ledger Judge for Jira](https://developer.atlassian.com/console/install/f5d70f0e-ee23-4c1d-8e94-d0481053c3e0?signature=AYABeP8WMBsloV6Z52FkG4gZwWsAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBdkkhkysg39c3wdi48pFqeAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCCNwvHlkDMI6iPGmgIBEIA7u%2BCsLcJR6MbjgA1EsbKR%2BF9SKlO3klnMfLte5KBFpzATuaShxgl3O01uL3FbScp5xso2sZ6MfWC56d0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGSwTLnKQfsk9PP2sQ9QRgeAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM6cW9VM9%2Buma5L4cIAgEQgDsVJbbwedJlfOMGMtaWPFPICjdSEeiqqVAfUY77uE4enbEnB3p8Lo%2FgkGRDQTo75IrGX9fv3apVWb3L9gAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbpfBG%2BoK%2BWBWw6mW3XNUrMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxzjXovatl14JHynIQCARCAO%2BAlRIi4YPqO2JH7%2BdNfk8nyJWh7FXrPCOMhPxqN4OSuGKlvHvSv0n0j97dIAv0zlSKC0oupcH3eBc5EAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPc8Qc6X8QN6iKvAd%2FO8dIz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJufLkO5PSaTjWamw7rxTbE6Mi3abGW1CfBKUaUQUtnMv727zcHsWCQFsSJneBTkicHJuknzMsO9i7q0jt5TA7dZ8M%3D&product=jira). A Jira site administrator can use this link to install the free judge app. [Privacy policy](../../PRIVACY.md).

## Before you start

- A Jira Cloud site administrator installs the judge app. Use a project where you can create and edit issues.
- The reviewer needs Browse Projects and Edit Issues, plus the **Review Ledger Reviewer** project role. A Jira administrator creates that exact role if absent; a project administrator adds the reviewer under project settings, People or Access. Administrator access alone does not grant acceptance.
- Rovo must be enabled for the account to use either agent. The panel quickstart works without configuring GitHub.
- Use a test site with only the judge distribution installed. Both distributions currently use identical panel and agent labels, and their stored histories are separate.

## Complete your first review

1. Create a disposable issue named **Review support queue ordering**. Open **Review Ledger** from the issue's app actions. Expand **Task filter quickstart and ordering history**. This included example uses three fixed tasks; it demonstrates revision binding without an external provider.
2. Select **Preserve original order**, click **Save requirement**, select **Original-order implementation (v1)**, then click **Run ordering check**. Expect **Current**. Copy the displayed run ID.
3. Select **Show newest first** and click **Save requirement**. Expect **Stale** for the same run ID: it passed an older requirement. Acceptance must remain unavailable.
4. Click **Explain this review** inside **Task filter quickstart and ordering history**. Ask: "Which revision did this run test, and why is it stale?" Compare the returned run ID and revisions with the panel. The agent explains evidence; it cannot approve it.
5. Run the original implementation against the new requirement. Expect **Failed**, with expected C, A and observed A, C. Select **Requirement-aware implementation (v2)** and click **Run ordering check**. Expect **Current** with a new run ID. The implementation selector controls the next execution; the evidence identifies the implementation already tested.
6. As the reviewer, click **Record acceptance**. Wait for success, reload the issue, reopen the panel, and locate that exact corrected run in acceptance history.

## Verify through a second agent

In Rovo Studio, create a separate verifier and add **Read acceptance review** from **Review Ledger Judge** as a tool. Use the [agent instructions](../../README.md#explain-a-review-in-jira-or-rovo-studio). In a fresh conversation ask about your issue key and explicitly request the **ordering** workflow. Compare its run and revisions with the panel. If two tools have the same name, select the judge app's tool.

## Inspect relevant context

Create a related issue describing why ordering matters: "Newest customer escalations are buried below older tickets." Record a reproduction, expected newest-first behavior, and the risk of overlooking a new escalation. Link it to the review issue using Jira's issue links and refresh **Related work**. Open the returned link to read the finding. The graph supplies the issue title and link, not its description or an automatic acceptance veto.

For the access test, create the related issue in a separate private, team-managed Jira project. In that project's settings, Access, choose Private and add only the reviewer. Do not add the ordinary tester. Verify under the tester account that opening the related issue URL directly is denied before checking graph results. Keep the review issue accessible to that tester. The reviewer should see the related link; the tester should retain the core review without that private link. Ask both agents about the same review under each account. Do not remove the tester's access to the review issue itself.

## Connect your own GitHub checks

Follow the [GitHub configuration guide](../../GITHUB-ACTIONS.md). Use **All** when every designated test is required for release. GitHub sign-in must use an administrator of the selected repository. This configuration is separate from the self-contained quickstart above.

## If a step fails

| Symptom | Check |
|---|---|
| Acceptance unavailable | Current evidence, issue access, a signed-in human account, reviewer role, and the same installation. Edit Issues is separately required to change requirements and run checks. |
| Agent or tool missing | Rovo access, judge app installation, and selected Studio tool. |
| Related work is unavailable | Contact publisher support: missing deployed query configuration or a graph service error can cause this. Core review remains usable. |
| No related work | Jira link exists, related issue is visible to the caller, then refresh. An empty graph result does not invalidate core evidence. |
| Two panels or different runs | Primary and judge apps have separate stores. Use one identity throughout. |

Report installation problems through [GitHub Issues](https://github.com/EVMlord/jira-review-ledger/issues); do not post credentials or personal evidence. See the [release record](../marketplace/release.md) for Marketplace status and matching production builds.

Building or deploying the app is not part of this walkthrough. Those instructions are in the [maintainer rehearsal](../../README.md#maintainer-distribution-rehearsal).
