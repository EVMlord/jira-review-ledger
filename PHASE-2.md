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
| Record acceptance, reopen and retry | Isaac accepted newest first against ordered-v2, run d2b48cbe-3a66-41c4-b900-8adf0b38eb67 at 2026-12-09T10:20:40.097Z. His authorized repeat from the signed-in panel left exactly one entry with the original timestamp after reopening. | Passed |
| Deny unauthorized acceptance | With only the reviewer role temporarily revoked, Isaac submitted from a previously eligible view. The resolver returned “You do not have permission for this action.” His Administrator role remained active. Restored and verified both roles. | Passed |
| Accept after another view saves a changed requirement | The second view showed stale under original order. Submitting the pre-edit view returned “Review changed. Refresh and review the current evidence.” The previously accepted newest-first run remained in history. | Passed |
| Accept after another view saves a newer run on the same revision | Restored newest first, refreshed both views, and reran ordered-v2. The new current run was e0761cf6-4a33-4a04-819b-b09394a72a1c. Submitting the superseded run from the other view returned the same rejection. | Passed |
| Independent issues | Created KAN-2 in the same space. Its panel showed missing, empty history and disabled acceptance while KAN-1 retained its accepted evidence. | Passed |
| Independent installations | Simulated isolation passed. The Forge CLI listed only the development installation on review-ledger-dev.atlassian.net. | Still unverified live |

For the human handoff, open KAN-1 and refresh the panel after the designated reviewer's role assignment. Check that the run ID matches the ordered-v2 row before recording your decision. Reopen the issue to inspect the saved actor, revision and run ID. The temporary HTTPS reviewer must be available for these actions.

On December 9, Isaac Ekhaguere received the dedicated Review Ledger Reviewer role in My Kanban Space. Jira showed both his existing role and the new role. After refreshing KAN-1, the panel showed current for ordered-v2 run d2b48cbe-3a66-41c4-b900-8adf0b38eb67 with expected and observed [C, A]. Record acceptance was enabled. This verifies the live role assignment and eligibility check.

### Recovering the WSL development reviewer

On December 9 at 02:13 Pacific, Ubuntu upgraded glibc from 2.39-0ubuntu8.9 to 8.13 and PCRE2 from 10.42-4ubuntu2.1 to 2.2. The public endpoint continued to reject unsigned requests with HTTP 401, but the native command failed with K0600 during snapshotting. The process-specific runtime below restored the release's declared host inputs while retaining the installed Ubuntu updates. Run these commands as the development service user in Bash.

```bash
set -eu
runtime="$HOME/phase2/reviewer-runtime-8.9"
lib=/usr/lib/x86_64-linux-gnu
mkdir -p "$runtime"
dpkg-deb -x /var/cache/apt/archives/libc6_2.39-0ubuntu8.9_amd64.deb "$runtime"
pcre=libpcre2-8-0_10.42-4ubuntu2.1_amd64.deb
curl -fsSL --retry 2 "https://snapshot.ubuntu.com/ubuntu/20261001T000000Z/pool/main/p/pcre2/$pcre" -o "$runtime/$pcre"
dpkg-deb -x "$runtime/$pcre" "$runtime"
isolate=(bwrap --bind / / --dev-bind /dev /dev --proc /proc)
for file in ld-linux-x86-64.so.2 libc.so.6 libpcre2-8.so.0.11.2; do
  isolate+=(--ro-bind "$runtime$lib/$file" "$lib/$file")
done
python3 - <<'PY'
import hashlib, json, pathlib, stat
home = pathlib.Path.home()
pins = json.loads((home / 'phase1/tool/supervisor.json').read_text())['hostBoundary']['inputs']
for pin in pins:
    p = pathlib.Path(pin['path'])
    if p.name in ('ld-linux-x86-64.so.2', 'libc.so.6', 'libpcre2-8.so.0.11.2'):
        p = home / 'phase2/reviewer-runtime-8.9' / p.relative_to('/')
    observed = (p.stat().st_size, stat.S_IMODE(p.stat().st_mode), 'sha256:' + hashlib.sha256(p.read_bytes()).hexdigest())
    if observed != (pin['size'], pin['mode'], pin['sha256']):
        raise SystemExit(f'Host input mismatch: {p}')
PY
isolate+=(-- "$HOME/phase1/tool/bin/kelft")
wrapper="$runtime/run-kelft"
{ printf '%s\n' '#!/bin/bash' 'set -eu'; printf 'exec %q ' "${isolate[0]}"; printf '%q ' "${isolate[@]:1}"; printf '%s\n' '"$@"'; } > "$wrapper"
chmod 700 "$wrapper"
cd ~/phase2/project
"$wrapper" doctor --json
"$wrapper" run review.kelft --project-root . -- newest newest pass
```

All six input modes, sizes and hashes matched. Doctor returned success and the native decision was current. The adapter was restarted with `KELFT_BIN="$runtime/run-kelft"` and the existing project, app ID, port and tunnel.
After recovery, reopening KAN-1 showed an empty history, the same newest-first run d2b48cbe-3a66-41c4-b900-8adf0b38eb67 with expected and observed [C, A], a current decision, and an enabled Record acceptance button. The first attempt had left no saved decision.

The original decision was recorded in the signed-in human session. For these follow-up tests Isaac explicitly authorized automated UI submissions for the repeat and rejection cases. The tests used two independent Edge views on KAN-1. Following each completed change in the second view, the stale first view submitted through the installed panel. The separate local concurrency test covers an edit during the acceptance operation itself.

The later failed reopen at 10:59:50.581Z had Forge invocation ID 5d244b9a-d9a6-4033-be40-d8cbaffe69e5. A subsequent refresh recovered the persisted acceptance. The resolver reports a generic message for non-successful remote responses. The adapter did not record per-request status or duration for that invocation. A later direct native classification completed successfully in 11.60 seconds against an 18-second subprocess limit. Those observations do not identify the cause of the earlier failure.

Verification commands included `pnpm.cmd --dir forge exec forge install list`, `pnpm.cmd --dir forge exec forge logs -e development --since 2h --limit 80`, and, from the Ubuntu project directory, `/usr/bin/time -f 'elapsed=%e exit=%x' ~/phase2/reviewer-runtime-8.9/run-kelft run review.kelft --project-root . -- newest newest pass`.
