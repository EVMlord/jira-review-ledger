# Review Ledger for Jira

**Approved Marketplace copy · Free · Publisher: EVMlord**

## Summary

Listing artwork includes the [app logo](images/app-logo.png) and [banner](images/app-banner.png).

Check whether a passing run still covers the Jira requirement under review, inspect linked work, and record who accepted the evidence.

## Highlights

| Title | Listing copy |
|---|---|
| Catch a passing check that went stale | Change a requirement and see which revision the run actually covered. Follow its run ID and compare expected and observed results before asking for fresh evidence. |
| Ask why a review is stale | Ask Acceptance Reviewer to explain the decision in Jira. A separate Rovo Studio agent can use the same read-only action through Atlassian MCP. |
| Inspect related work with Jira permissions | Open linked Jira work items from Teamwork Graph. Each reviewer sees the issues they can access and can continue the review when no related work is available. |

## Details

Review Ledger is for software teams that use Jira to decide whether work meets a requirement. Connect a GitHub App installation, choose the trusted branch and workflow jobs, and select whether all or any designated checks must pass. Review Ledger shows the criterion revision, evidence status and supporting run. A project reviewer can record eligible evidence as accepted and reopen that decision later.

In production 4.8.0, reviewers can authorize their own GitHub account and browse available installations, repositories, branches, commits, workflows and observed jobs. Device codes have a copy button with a manual-copy fallback. Repository and configuration permissions are rechecked before a selection is saved; browsing access does not grant acceptance authority.

For a first evaluation, use the built-in ordering example. Run the original implementation, change only its requirement, then ask the Rovo agent why the passing check is stale. No GitHub repository is needed for this walkthrough. GitHub evidence import and dispatch require an administrator to connect an authorized repository; dispatch also requires write access to Actions.

## Support and privacy

Review Ledger uses the unmodified [Marketplace End User Agreement v1](https://www.atlassian.com/licensing/marketplace/end-user-agreement-v1) as its customer terms.

General support is available through [GitHub Issues](https://github.com/EVMlord/jira-review-ledger/issues). Send private privacy requests to buidl@evmlord.dev. The production integration uses Atlassian Forge storage, an authenticated reviewer hosted on Vercel, an optional GitHub connection, and Atlassian Rovo. See the [privacy policy covering both distributions](../../PRIVACY.md).

Security reports also go to buidl@evmlord.dev. The [security policy](../../SECURITY.md) describes reporting, response and application controls.

## Privacy and security answers

- Forge stores installation-specific review history, configuration, criterion revisions, GitHub evidence, and reviewer identities. GitHub device sign-in uses expiring Forge secret storage.
- Personal GitHub browsing tokens use encrypted Forge secret storage and expire within eight hours of starting sign-in, or earlier at provider expiry. The temporary repository catalog shares that expiry; disconnect deletes the session and catalog. Pending device credentials expire within fifteen minutes. See privacy policy v1.3 for the complete disclosure.
- The Vercel reviewer receives a Forge invocation token and calculation inputs for evidence classification, ordering or policy. Graph-linked issue titles and URLs remain in Atlassian. The review ledger is stored in Forge.
- Teamwork Graph and agent reads use the invoking user's permissions. Rovo can receive the visible linked issue keys, summaries and URLs along with the review evidence. Human acceptance is a separate permission-checked action.
- Installation removal, hosting logs and Atlassian's platform storage lifecycle are described in the privacy policy. Confirm any provider retention, data residency, compliance certification or security-program claims against the publisher's actual accounts before answering Marketplace questionnaire fields.

## Screenshots and captions

These are earlier rehearsal captures of the included ordering example and Graph lookup. They remain representative of those behaviors; they do not depict the new GitHub picker or claim to be fresh 4.8.0 captures. The Marketplace submission is currently locked, so repository copy updates are not confirmation that Marketplace fields changed. See the [current review record](release.md).

| Highlight | Image | Marketplace crop | Caption |
|---|---|---|---|
| Catch a passing check that went stale | [Evidence](images/review-evidence.png) | [Crop](images/review-evidence-crop.png) | The observed order still matches the old requirement. Changing the required order makes the same passing run stale. |
| Ask why a review is stale | [Rovo explanation](images/agent-explanation.png) | [Crop](images/agent-explanation-crop.png) | Acceptance Reviewer cites the passing run and explains the difference between its checked revision and the revision under review. |
| Inspect related work with Jira permissions | [Related work](images/linked-work.png) | [Crop](images/linked-work-crop.png) | An authorized reviewer sees a linked test issue. Reviewers without access retain the core review without receiving that private link. |

## Listing form references

| Requested Forge scope | Purpose |
|---|---|
| read:jira-work | Read the issue and project in the invoking user's context and check access before returning evidence. |
| read:jira-user | Identify the acting user and check the project role for acceptance. |
| read:graph:issue:jira | Read visible Jira issue links from Teamwork Graph under the caller's permissions. |
| storage:app | Save configuration, evidence, acceptance history and short-lived device-flow state in installation-specific storage. |
| report:personal-data | Report retained account IDs to Atlassian and erase closed-account identifiers from review history. |

The remote host jira-review-ledger.vercel.app validates signed Forge requests and computes Kelft decisions. GitHub API calls to api.github.com verify repository, branch, commit and workflow evidence and can dispatch an authorized workflow. github.com handles GitHub device sign-in. Credentials are provisioned by the publisher in Forge. Jira administrators authorize only their own GitHub installation and repositories.
