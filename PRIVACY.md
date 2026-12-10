# Review Ledger Judge privacy policy

Version 1.0 | Effective December 10, 2026

EVMlord provides Review Ledger Judge for teams evaluating review evidence in Jira. This policy covers the Forge app, its hosted reviewer, and its read-only Rovo action.

## What the app uses and why

| When you use the app | Information used |
|---|---|
| Open a review | Review Ledger asks Jira whether you can access the issue. It uses issue and project identifiers, your Atlassian account ID, and applicable permissions and project roles to control access and available actions. |
| Configure or run a check | The app stores the criterion you enter, revision identifiers, policy settings, designated checks, and their results. For the ordering example, evidence includes the expected and observed order. |
| Connect GitHub | The app verifies the connecting administrator with GitHub and records their numeric GitHub user ID, repository and installation identifiers, and workflow configuration. It uses short-lived credentials for GitHub requests. Pending device sign-in data uses Forge secret storage with a 15-minute expiry. |
| Import or dispatch a workflow | The app exchanges repository, workflow, branch, commit and run information with GitHub. Stored evidence can include job names, run and attempt IDs, provider links, outcomes and the revision checked. Dispatch is available on connections configured for it. |
| Record acceptance | The app stores the reviewer's Atlassian account ID, time, reviewed revision, applicable policy and supporting evidence so the team can identify who accepted what. Later edits preserve that history. |

## Where information goes

**Atlassian** hosts the Jira integration and the app's installation-specific Forge storage. When you ask a Rovo agent about a review, the action checks your Jira access before returning review facts to Rovo. Depending on the workflow, those facts can include your team's criterion text, decision, revisions, policy, check names, commit and run links. Atlassian processes the conversation under the site's Rovo settings. The action is read-only. Recording acceptance requires a separate human action in Jira.

**Vercel** hosts the judge app's Kelft reviewer. Forge sends a signed invocation token and the inputs needed for the calculation, such as a revision identifier, commit SHA, policy and observed outcomes. The reviewer returns the result to Forge. The application stores the review history in Forge. Hosting providers may separately process operational information, such as request timing and errors, in their service logs.

**GitHub** receives requests when a team links a repository, verifies evidence or requests a workflow run. GitHub retains the original workflows and runs under the repository owner's settings.

## Retention and privacy requests

Review Ledger keeps issue evidence, configuration history and acceptance records across edits while the app is installed. Atlassian currently retains Forge-hosted app storage for 28 days after uninstallation. Jira issues, GitHub runs, Rovo conversations and public support posts have their own lifecycles. [Atlassian's Forge storage lifecycle](https://developer.atlassian.com/platform/forge/storage-reference/hosted-storage-data-lifecycle/)

For questions about access to a review or a request to correct or delete personal information, contact your Jira site administrator or email **buidl@evmlord.dev**. Identify the app and Jira site so the publisher can locate the relevant installation and verify your request. For general product questions, use the public issue tracker. Keep private review evidence, account identifiers and credentials out of public support posts. [Review Ledger support](https://github.com/EVMlord/jira-review-ledger/issues)
