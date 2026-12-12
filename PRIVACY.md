# Review Ledger privacy policy

Version 1.3 | December 12, 2026

This policy covers Review Ledger for Jira and Review Ledger Judge, both published by EVMlord. It applies to the Forge app, hosted reviewer, and read-only Rovo action in both distributions.

## What the app uses and why

| When you use the app | Information used |
|---|---|
| Open a review | Review Ledger asks Jira whether you can access the issue. It uses issue and project identifiers, your Atlassian account ID, and applicable permissions and project roles to control access and available actions. |
| Configure or run a check | The app stores the criterion you enter, revision identifiers, policy settings, designated checks, and their results. For the ordering example, evidence includes the expected and observed order. |
| Connect GitHub | The app checks the connecting user's GitHub identity and repository administrator permission. Installations with privacy reporting enabled store the verification result, repository and installation identifiers, and workflow configuration. Earlier versions stored the numeric GitHub user ID. The reporting upgrade removes that ID from historical configurations and acceptance snapshots. Pending device sign-in data uses Forge secret storage with a 15-minute expiry. |
| Import or dispatch a workflow | The app exchanges repository, workflow, branch, commit and run information with GitHub. Stored evidence can include job names, run and attempt IDs, provider links, outcomes and the revision checked. Dispatch is available on connections configured for it. |
| View related work | The app uses the source Jira issue identifier and site context to query Teamwork Graph as the invoking user. It displays up to five visible linked issue keys, summaries and URLs. The graph lookup runs per request. |
| Record acceptance | The app stores the reviewer's Atlassian account ID, time, reviewed revision, applicable policy and supporting evidence so the team can identify who accepted what. Later edits preserve that history. |

## Personal GitHub browsing sessions

When you connect your own GitHub account to browse repositories, branches, workflows, jobs and commits, the app retains the user access token in Forge encrypted secret storage, scoped to the app installation, Jira project and your Atlassian account through a hashed key. The session expires within eight hours of starting sign-in, or earlier when GitHub expires the token. It stores no refresh token or GitHub profile. A temporary repository catalog retains repository names, IDs, installation IDs and permission flags until the same expiry. Commit subjects are displayed without author profiles or message bodies and are not added to this catalog. Disconnect deletes the session and catalog; rejected or expired credentials cannot be reused. Pending device credentials expire within fifteen minutes. Opaque login-generation markers expire within eight hours and prevent a disconnected sign-in from reopening a session.

## Where information goes

**Atlassian** hosts the Jira integration and the app's installation-specific Forge storage. When you ask a Rovo agent about a review, the action checks your Jira access before returning review facts to Rovo. Depending on the workflow, those facts can include your team's criterion text, decision, revisions, policy, check names, commit and run links, and visible linked Jira issue keys, summaries and URLs. Atlassian processes the conversation under the site's Rovo settings. The action is read-only. Recording acceptance requires a separate human action in Jira.

**Vercel** hosts the Kelft reviewer used by both distributions. Linked-issue titles and URLs are processed in Atlassian and are outside the inputs sent to this reviewer. Forge sends a signed invocation token and the inputs needed for the calculation, such as a revision identifier, commit SHA, policy and observed outcomes. The reviewer returns the result to Forge. The application stores the review history in Forge. Hosting providers may separately process operational information, such as request timing and errors, in their service logs.

**GitHub** receives requests when a team links a repository, verifies evidence or requests a workflow run. GitHub retains the original workflows and runs under the repository owner's settings.

## Retention and privacy requests

The reporting upgrade periodically sends retained Atlassian account IDs and their data timestamps to Atlassian's Privacy API. When Atlassian reports an account closed, the app removes the identifier from stored actor fields, including historical acceptances. The team can still see the decision, revision, evidence and time. The review history then labels the actor "Former reviewer." Each installation processes its own records.

Review Ledger keeps issue evidence, configuration history and acceptance records across edits while the app is installed. Atlassian currently retains Forge-hosted app storage for 28 days after uninstallation. Jira issues, GitHub runs, Rovo conversations and public support posts have their own lifecycles. [Atlassian's Forge storage lifecycle](https://developer.atlassian.com/platform/forge/storage-reference/hosted-storage-data-lifecycle/)

For questions about access to a review or a request to correct or delete personal information, contact your Jira site administrator or email **buidl@evmlord.dev**. Identify the app and Jira site so the publisher can locate the relevant installation and verify your request. For general product questions, use the public issue tracker. Keep private review evidence, account identifiers and credentials out of public support posts. [Review Ledger support](https://github.com/EVMlord/jira-review-ledger/issues)
