# Phase 2 · Review an issue's ordering evidence

The **Ordering requirement** field in the Review Ledger panel is authoritative for the issue. Original order is the initial choice. Its two stable revision IDs are `original` and `newest`. Summary, description, assignee, and other Jira fields are outside that revision identity. The issue-scoped field lives in Forge storage. Phase 1 demo selections supplied no stored evidence, so the first review starts at `missing`.

The registered check `open-task-order-v1` runs native `ordering.kelft` on A (open, oldest), B (closed), and C (open, newest). The panel lets a developer run either the original-order implementation or the corrected implementation against the same oracle. Each stored run includes its ID, timestamp, implementation, checked revision, outcome, expected order and observed order. The existing `review.kelft` evaluates that evidence. The standalone three-argument CLI and its nine tests still apply.

## Permission and storage setup

The resolver reads the issue as the invoking Jira user. Changing the requirement and recording a check run require Edit Issues. Acceptance requires issue access and the dedicated Review Ledger Reviewer project role. Acceptance checks the actor's Jira account type and identity and evaluates their project role membership as that user. The default role name is **Review Ledger Reviewer**. A Jira administrator creates the dedicated role and the project administrator assigns the intended human reviewers. The owner chooses the reviewers. Test denial using an issue viewer outside that role.

Forge KVS isolates installations. Within an installation, a sequence of immutable records is keyed by Jira issue ID. Each change writes the next record with `FAIL_IF_EXISTS`. An acceptance first verifies the exact displayed evidence with Kelft and checks permissions again. A concurrent requirement edit or newer run wins the same slot and invalidates the old write. Acceptance records contain the actor's account ID and a snapshot of the run. The history view follows the links to prior decisions. [Forge KVS](https://developer.atlassian.com/platform/forge/storage-reference/kvs/) · [Jira expression user roles](https://developer.atlassian.com/cloud/jira/platform/jira-expressions-type-reference/)

## Reproduce the independent checks

From the repository root with the verified compiler on PATH, Node 24.22.1 and pnpm 9.15.9:

```powershell
kelft check ReviewLedger.kelft --json
kelft check ordering.kelft --json
kelft run ordering.kelft --project-root . -- original original-v1
kelft run ordering.kelft --project-root . -- newest original-v1
kelft run ordering.kelft --project-root . -- newest ordered-v2
./test-review.ps1
$env:KELFT_BIN = (Get-Command kelft.exe).Source
pnpm.cmd --dir remote install --frozen-lockfile
pnpm.cmd --dir remote test
pnpm.cmd --dir forge install --frozen-lockfile
pnpm.cmd --dir forge exec node --test test/ledger.test.mjs
pnpm.cmd --dir forge run build
```

For Linux use the same commands with the Linux compiler and export `KELFT_BIN` to its absolute path. The HTTP tests run both the fixture and classifier through the real broker when this variable is set. The concurrency tests use a deterministic in-memory store implementing conditional creation and simulate authorization responses. Real Jira role membership and hosted KVS semantics need live evidence.

## Development installation and manual verification

Use the verified Ubuntu host and HTTPS setup from Phase 1. Copy **both** `review.kelft` and `ordering.kelft` into `REVIEW_PROJECT`. Install the remote dependencies from its frozen lockfile and start `remote/server.js` with the registered app ID and verified compiler. Supply the actual remote HTTPS origin to Forge, build, lint and deploy the development app. Have the site owner review the installation upgrade with `pnpm --dir forge exec forge install --upgrade --environment development --product Jira --site review-ledger-dev.atlassian.net`. The new scopes are `read:jira-work`, `read:jira-user` and `storage:app`.

| Live scenario | Expected result |
|---|---|
| Open an issue without a run | Missing evidence. Acceptance unavailable. |
| Run original v1 under original order, then edit the Jira summary and refresh | Current, expected and observed [A, C], same run and revision after the summary edit. |
| Save newest first | Stale. The displayed evidence identifies the earlier original-order revision. |
| Run original v1, then corrected v2 | Failed with expected [C, A], observed [A, C]. A separate v2 run becomes current with both [C, A]. |
| Human reviewer records acceptance and reopens the issue | History shows the human's account ID, accepted revision, check, implementation and run. Retrying preserves one decision. |
| User with issue access outside the reviewer role attempts acceptance | The server denies the request and decision history stays unchanged. |
| Open current evidence in two sessions, edit the requirement or record a newer run in one, attempt acceptance from the older view | The old acceptance is rejected, including a newer run on the same revision. |
| Edit after acceptance; open a second issue | The original decision still identifies its original evidence. The second issue has independent evidence and history. |

## Observed checks on December 9, 2026

The pinned public compiler (v0.1.0-alpha.2) accepted the combined Intent. Its JSON report listed 17 obligations as unverified. The Windows CLI baseline passed all nine cases. Both Windows and Ubuntu 24.04 passed all six HTTP test groups with the native compiler enabled. The three ledger test groups passed using simulated identity and storage.

Development deployment and installation succeeded with these commands after setting the app ID and the temporary HTTPS origin. The public adapter returned HTTP 401 to an unsigned POST to /ordering.

```powershell
pnpm.cmd --dir forge run build
pnpm.cmd --dir forge exec forge deploy --environment development --non-interactive --approve MAJOR_VERSION_RULE
pnpm.cmd --dir forge exec forge install --upgrade --environment development --product Jira --site review-ledger-dev.atlassian.net --non-interactive --confirm-scopes
```

The installed version was 3.0.0 on review-ledger-dev.atlassian.net. The signed-in Edge panel on KAN-1 showed missing with acceptance disabled, then current for original-v1 with expected and observed [A, C].

| KAN-1 action | Result observed in the installed panel | Status |
|---|---|---|
| First view | Missing, acceptance disabled | Passed |
| Run original-v1 for original order | Current, expected and observed [A, C], run 514a0860-5ea5-42e8-b915-94427003b62a | Passed |
| Save newest first | Stale, same run and checked original-order revision | Passed |
| Rerun original-v1 | Failed, expected [C, A], observed [A, C], run 23d56ff5-a630-4d45-9520-67ccd5de2479 | Passed |
| Run ordered-v2 | Current, expected and observed [C, A], run d2b48cbe-3a66-41c4-b900-8adf0b38eb67 | Passed |
| Temporarily change Jira summary and refresh | Same current newest-first run and orders. Restored original summary. | Passed |
| Record acceptance, reopen, retry, edit after acceptance | Passed with simulated storage and authorization. Requires the designated human reviewer in Jira. | Still unverified live |
| Deny unauthorized acceptance | Disabled button on current evidence observed. Server rejection passed locally with simulated authorization. | Still unverified live at the server |
| Race acceptance with edit or superseding run | Rejection passed locally. Requires a stale authorized browser view in Jira. | Still unverified live |
| Independent issue and installation histories | Passed with separate simulated issues and installations. | Still unverified live |

For the human handoff, open KAN-1 and refresh the panel after the designated reviewer's role assignment. Check that the run ID matches the ordered-v2 row before recording your decision. Reopen the issue to inspect the saved actor, revision and run ID. The temporary HTTPS reviewer must be available for these actions.
