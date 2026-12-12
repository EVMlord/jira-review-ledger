# Review a team's GitHub Actions check in Jira

A Jira project can connect multiple repositories. Each issue reviews one repository and criterion. A project administrator can designate jobs within one workflow or across workflows on the repository's trusted branch. Each multi-check decision reviews a single full commit SHA.

## Repository owner setup

1. Install [Review Ledger for Jira](https://github.com/apps/review-ledger-for-jira/installations/new) on the selected repository. Grant Contents read and Actions read. Jira dispatch requires Actions write. The repository picker discovers the installation ID; users do not copy it.
2. Select a trusted branch and a workflow containing the real test job. Protect that branch and its workflow changes. Configure an exact, unique job display name. The workflow must support manual dispatch from the default branch. Add this input to its existing triggers and set its run name:

   ```yaml
   run-name: Review Ledger ${{ inputs.review_reference }} ${{ github.ref }}
   on:
     workflow_dispatch:
       inputs:
         review_reference:
           description: Reference from the Jira issue
           required: true
           type: string
   ```

   Keep existing push and pull-request triggers alongside dispatch. If the workflow also handles those events, a conditional run name can preserve their usual names. A dispatch must produce exactly `Review Ledger <reference> refs/heads/<trusted-branch>`. Keep the reference out of shell commands. This checkout includes a [working workflow definition](.github/workflows/review-ledger.yml) for its own ledger tests. An owner must publish the workflow before GitHub can dispatch it. [GitHub workflow dispatch](https://docs.github.com/en/rest/actions/workflows)
3. Open **Choose GitHub repositories and commits**, click **Connect my GitHub**, use **Copy code**, then **Open GitHub sign-in** and approve the code. If browser clipboard access is blocked, the code is selected for Ctrl+C (Command+C on Mac). Return and click **Check authorization**. Select the GitHub account, repository and trusted branch. Repository search filters loaded results; use **Load more repositories** to include additional pages. **Install app or add repositories** opens the GitHub App access settings. Refresh available accounts afterward.
4. As both a Jira project administrator and a GitHub repository administrator, choose a workflow and a recent run, then add its observed job names. Matrix job names remain exact. For a job without a run, enter its exact name using **Add new job**. Repeat across workflows, choose All/Any and optional dispatch, then **Save connection and checks**. The server independently rechecks both administrator permissions.

Each reviewer connects their own GitHub account before browsing private metadata or selecting a new commit. Choose the configured repository and trusted branch, select a commit, then **Review selected commit**. **Copy full SHA** copies the entire identifier; a browser that blocks clipboard access selects the text for Ctrl+C. The app preserves full 40- and 64-character lowercase hexadecimal identities. This does not claim that GitHub accepts every Git object format; the provider must return and verify the actual commit and branch ancestry.

Browsing uses a per-installation, per-project, per-reviewer encrypted session capped at eight hours, or the provider's earlier expiry. No refresh token or GitHub profile is retained. Disconnect clears that session and cached repository choices. Expired/revoked access requires reconnection. Viewing previously imported Jira evidence does not require a GitHub browsing session.

The publisher enables Device Flow on the GitHub App and sets GITHUB_APP_ID, GITHUB_APP_CLIENT_ID, and the encrypted GITHUB_APP_PRIVATE_KEY_B64 in each Forge environment before deployment. The backend signs installation assertions. GitHub sign-in verifies administrative access to the selected repository and binds it to the Jira project. Device codes expire within 15 minutes. Reconnecting invalidates open views and outstanding references from the previous configuration. Uninstall the app or remove the repository from the installation to revoke access.

## Designate and review multiple checks

1. Connect your own GitHub session and save each repository connection through the picker. On a fresh issue with multiple project connections, select the review repository before saving a criterion. Existing issues retain their repository and recorded decisions.
2. In **Project connection settings**, enter one workflow filename and exact job display name per line, separated by a space. For example, enter `build.yml unit tests`, `build.yml lint` and `audit.yml audit` on separate lines. Choose the project default and repository override, then **Save checks and policy**. Each workflow needs the dispatch input and run name shown above. The configuration supports up to 32 designated jobs.
3. Save the criterion and select a commit from the picker for the configured repository and trusted branch. Choose a workflow and either issue a reference for a manual GitHub dispatch or start it from Jira. Verify each workflow's run URL. One import records the designated jobs for that workflow attempt together. Rows display the checked criterion, checked revision, SHA, job, run, attempt and state. Runs on another commit can be inspected as historical evidence.
4. **All** requires every designated check to have a current pass. **Any** requires one current pass. Neither permits acceptance with zero checks. The panel retains the other checks in the review, including failures and missing evidence. The native policy evaluator compares both the criterion revision and the full SHA.
5. Record an authorized acceptance and reopen the issue. The history contains the selected commit, effective policy and source, reviewer, and the complete set of check observations used in the decision.

An existing single-job connection keeps the original reviewer path until a project administrator selects **Save checks and policy**. An existing single job retains its criterion revision when its designation is preserved. Deploy `classify-http.kelft` and `policy.kelft` alongside `review.kelft` and `ordering.kelft` in the native reviewer's project directory.

## Installed Kelft verification

On December 9, 2026, the development installation used its authenticated Forge resolver to execute Kelft WebAssembly under the existing Custom UI script policy. The native reviewer remained behind Forge Invocation Token validation.

- On KAN-6 the ordering check passed. After changing the requirement to newest-first, **Review evidence** classified the same original-order run `939235e6-633f-4aa8-85bb-46052cc17c7c` as stale. The native CLI returned the same reason. [Ordering rehearsal](https://review-ledger-dev.atlassian.net/browse/KAN-6)
- On KAN-5, development version 7.3.0 rendered audit as current, negative as failed and unit as current for commit `7f75420505cf69cd2a0aa1a8fe2ba54f019430be`. The repository's Any override permitted acceptance. The prior acceptance retained its policy, commit and all three check states. Replaying the same observations with the public compiler returned `{"eligible":true,"states":["current","failed","current"]}`. [Multi-check rehearsal](https://review-ledger-dev.atlassian.net/browse/KAN-5)

The Windows verification ran 18 domain and resolver tests and eight HTTP and native integration tests. A local clean checkout built from the implementation snapshot, a fresh pnpm store, the public Windows alpha.2 executable and its public source tag reproduced the panel Wasm, both resolver images and both browser bundles byte for byte.

## Run and verify

1. An issue editor saves a criterion such as “The exported inventory includes a currency for each price.” The revision identifies its text and designated repository, workflow, branch and job.
2. **Run in GitHub:** choose **Prepare reference for GitHub**, use the issued reference when starting the workflow on the trusted branch, paste the run URL in Jira, and select **Verify run**. **Run from Jira:** select **Run from Jira**, wait for the designated job, then select **Verify run** using the populated URL. After an interrupted dispatch, refresh and check GitHub for the issued reference before starting another run.
3. Inspect the checked criterion, current and checked revisions, exact commit, job conclusion and run attempt. A later criterion edit leaves a late result attached to the original text. Preparing a newer reference for the current criterion requires evidence for that reference. An unavailable provider leaves the stored observation available. A queued job may require a later refresh and verification.
4. An authorized reviewer records acceptance. The resolver rechecks the latest provider attempt, native classification, project configuration, issue version and Jira permissions. Reopen the issue to inspect the actor, criterion, policy and run attempt. With one designated check, All and Any both require its current pass.

## Development verification

The standalone workflow verifies `dev` and `main` pushes and pull requests using public alpha.3 on Windows, macOS and Ubuntu. It replays the accepted GitHub-browser fixtures without Codex; Ubuntu runs those checks inside its offline guest. The Windows job also runs the synthetic picker browser test. Locally, run `node forge/test-support/picker-smoke.mjs` after installing Forge dependencies. It defaults to Edge on Windows or Chrome elsewhere; `BROWSER_BIN` selects another Chromium executable. It uses synthetic GitHub responses and the compiled Kelft gate, with no account access.

Using Node 24.22.1, pnpm 9.15.9 and the verified Kelft release:

```powershell
pnpm.cmd --dir forge install --frozen-lockfile
pnpm.cmd --dir forge exec node --test test/ledger.test.mjs test/github.test.mjs
pnpm.cmd --dir forge run build
$env:KELFT_BIN = (Get-Command kelft.exe).Source
pnpm.cmd --dir remote install --frozen-lockfile
pnpm.cmd --dir remote test
# Set REVIEW_LEDGER_APP_ID and REVIEW_LEDGER_REMOTE_URL as in the Phase 2 runbook.
pnpm.cmd --dir forge exec forge lint
```

Deploy the updated remote adapter as well as the Forge app. The adapter now accepts SHA-256 revisions through its existing authenticated classify route. Forge uses the github-review-record entity and backend egress to api.github.com and github.com. Install the development upgrade before opening the team panel.

For the live delayed-result test, issue a reference for criterion A and start the workflow. Edit the text to B before verifying its result. A passing job must appear as stale with A still visible. Prepare another reference for B, verify a passing run and reopen its human decision. Exercise both entry paths, a wrong run link, a provider failure, a duplicate import and a GitHub rerun.

## Pilot evidence

### Commit-scoped policy verification

The public Windows x86-64 Kelft v0.1.0-alpha.2 command `kelft check ReviewLedger.kelft --project-root . --json` accepted the new `must reviewedCommit` declaration. It reported semantic hash `51f9d63b2e8f680475ea3b478dcec9491f0aa1954ae9721db601fb9a4bf224ed` and 32 unverified obligations. The structural check and the independent execution results below provide different evidence.

| Scenario | Observed result |
|---|---|
| One successful and one failing job from a real workflow attempt | Passed through the GitHub verifier and native Linux compiler. All returned ineligible; Any returned eligible. Both returned current and failed, in job order. |
| Passing jobs in two real workflows | Passed through the GitHub verifier and native compiler. All returned eligible for the same SHA. Substituting a passing run from another SHA returned ineligible with current and stale states. |
| Empty check lists and missing evidence | Passed over authenticated HTTP with the pinned compiler. Empty All and Any both returned ineligible. |
| Repository defaults and overrides, repeat import, acceptance retry, stale open view and historical snapshot | Passed with simulated provider, Jira identity and storage. |
| Installed single-job migration and fresh import | Passed. The development panel displayed the existing run as current after selecting its SHA. Jira dispatched and imported a new passing run for that commit. After recording acceptance and reloading the issue, both the new per-check snapshot and the pre-migration decision were visible. |
| Mixed-result acceptance and cross-workflow policy via the installed Jira panel | Passed on December 9, 2026. A fresh issue showed three missing checks. Jira dispatched two workflows on one commit. After import, two jobs were current and one failed. The project default All disabled acceptance. The repository override Any enabled it with the same evidence. After recording acceptance and reloading the issue, history retained the reviewer, timestamp, criterion revision, commit, effective policy, both run attempts and all three outcomes, including the failure. |

Development 6.3.0 was deployed. All 13 Forge/domain tests, seven native-enabled Linux HTTP test groups, and nine standalone Windows CLI checks passed. The Linux broker also evaluated 32 passing checks in one invocation. The real provider runs above used synthetic fixture jobs in a private repository. Their identifiers are omitted.

### Installed multi-check verification on December 10, 2026

The development Jira panel on KAN-7 used Vercel and a dedicated private GitHub Actions repository. The checks below used the installed resolver and real workflow attempts.

| Scenario | Observed result |
|---|---|
| Acceptance from an outdated view | Switching the repository override from Any to All made the same mixed evidence ineligible. Trying to accept from the open Any view failed. Editing the criterion separately also invalidated an open eligible view. Removing the reviewer's role caused a permission denial. Acceptance history stayed empty. The original policy, criterion and role were restored. |
| Evidence identity | Jira rejected a different repository, a run issued for another issue, an audit workflow using a build reference (run `48517466864`), and a build on another branch (run `48517554268`). A successful job with a different name in run `48517256004` left the designated audit check missing. |
| Skipped, cancelled and rerun jobs | Jira imported the skipped negative job in run `48517278776` as missing. For run `48517735434`, GitHub and Jira both showed the skipped negative job and cancelled unit job. Reimporting run `48516236278` after a rerun showed attempt 2. KAN-5 retained its original attempt-1 acceptance history. |
| Loss and recovery of provider access | Removing only the pilot repository from the Review Ledger GitHub App installation caused fresh import and acceptance requests to return GitHub HTTP 404. History stayed empty. Restoring repository access allowed import of the same attempt. Service-wide timeouts and 5xx responses have simulated coverage. |
| Read-only connection | KAN-7 hid **Run from Jira** and issued a reference for a manual GitHub dispatch. Jira imported successful audit run `48522463970`, attempt 1, at commit `6675116d2a4da3a0e60062c67da29854455fe0dc` as current. A temporary development panel control scoped to that reference invoked the installed resolver with the current issue sequence. It returned “This connection permits read-only access.” Refresh retained the same issued reference, and GitHub listed only the manual run for that commit. |

The pilot workflow files were restored to their original tree and the temporary test branch was removed.

The standalone-binding rehearsal repeated the read-only import through the migrated Kelft form. Jira issued a reference for manual audit run `48534139959`. Reopening KAN-7 showed attempt 1 at the selected commit. After restoring the original repository connection and reviewed commit, a fresh view showed **Run from Jira** enabled. Review Ledger development 8.5.0 also returned the expected stale decision on KAN-6 and preserved KAN-5’s mixed evidence and acceptance history.

### Earlier single-job pilot

The installed development panel retained its verified project connection after the upgrade to 6.0.0. The public reviewer rejected an unsigned `POST /classify` with HTTP 401. The signed issue-panel request returned the native `missing` decision for a newly saved criterion.

The pilot used a temporary HTTPS tunnel to the Ubuntu reviewer. Ubuntu could not reach Atlassian's signing-key host directly during the rehearsal. A loopback CONNECT proxy on Windows restricted to that hostname and port 443 allowed Node to retrieve the public keys over end-to-end TLS. The adapter continued to check the Forge token. A healthy public ingress alone does not establish that the adapter can retrieve signing keys.

This table records the first single-job rehearsal. For current verification status, see [Installed multi-check verification on December 10, 2026](#installed-multi-check-verification-on-december-10-2026).

| Scenario | Local evidence | Installed Jira + GitHub |
|---|---|---|
| Issue reference, run in GitHub and import | Passed with a simulated provider | Passed through a manual GitHub Actions API dispatch. Jira showed the matching commit and attempt as current. |
| Edit the criterion after importing a pass | Passed with native classification | Passed. Jira retained the original passing evidence and classified it as stale. |
| Dispatch from Jira and record the exact returned run | Passed with a simulated provider | Passed. A distinct reference and run were issued for the revised criterion. GitHub and Jira agreed on the successful attempt and commit. |
| Deny dispatch for a read-only connection | Passed with a simulated provider | Unverified |
| Late pass after editing the criterion | Passed with immutable reference snapshots and native Kelft classification over authenticated HTTP | Passed. The passing job remained attached to A and was stale against B. The acceptance button was disabled and history remained empty. |
| Change only the assignee after a verified pass for B | Revision uses the criterion and designated check configuration | Passed. A fresh issue window showed the new assignee and identical current evidence. The panel link opened the successful job's run attempt on GitHub. |
| Wrong repository, workflow, ref, job or reference | Passed rejection cases | Unverified |
| Import the same completed attempt twice | Passed with a simulated provider, including a sequence check | Passed. Both imports showed identical evidence and decision. |
| Failure, skipped/cancelled jobs, rerun, provider outage | Passed with simulated provider responses | A deliberately failing job was verified live. Skipped and cancelled jobs, reruns and provider outage remain unverified live. |
| Record acceptance and reopen the issue | Passed with simulated authorization and conditional storage | Passed in a fresh browser window. The persisted timestamp, reviewer account, revised criterion, revision, effective policy, commit, run, attempt and outcome matched the original decision. |
| Reject an acceptance after permissions, criterion or project settings change | Passed with simulated authorization and conditional storage | Unverified for the GitHub workflow |

On December 9, 2026, a fresh development issue initially showed missing evidence and empty acceptance history. GitHub recorded the start of the designated job for criterion A at 17:16:31 UTC. Jira had finished saving criterion B by 17:16:54. A direct GitHub API read at 17:17:12 still showed the same job in progress without a completion timestamp. GitHub recorded success at 17:18:34. Importing the completed run showed A's text, revision, commit and attempt alongside B's different current revision.

All ten Forge/domain tests passed on Windows. The HTTP suite passed all six tests with the native compiler on Ubuntu, including authenticated ordering and classification. On Windows the same suite passed four and skipped the two native checks. Forge accepted the development deployment with the remote-origin change approved. The approved Intent retained semantic hash `ab1f41873ff26d749c3e1836d540a52342e83d275cc280bb8aa9311a256ddd65`.
