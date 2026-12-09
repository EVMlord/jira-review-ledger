# Review a team's GitHub Actions check in Jira

This increment supports one connected repository and one designated job per Jira project, and one team criterion per issue. The task filter quickstart and its existing acceptance history remain accessible in the same panel.

## Repository owner setup

1. Install the publisher's GitHub App on the selected repository. Grant Contents read and Actions read. Jira dispatch requires Actions write. Note the numeric installation ID.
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
3. Open **Project connection settings** as a Jira project administrator. Enter the installation ID, repository, workflow filename, exact job name and trusted branch. Select the policy and enable dispatch if approved. Click **Verify GitHub connection**, open GitHub sign-in, and approve the displayed code as an administrator of that repository. Return to Jira and click **Check sign-in**.

The publisher enables Device Flow on the GitHub App and sets GITHUB_APP_ID, GITHUB_APP_CLIENT_ID, and the encrypted GITHUB_APP_PRIVATE_KEY_B64 in each Forge environment before deployment. The backend signs installation assertions. GitHub sign-in verifies administrative access to the selected repository and binds it to the Jira project. Device codes expire within 15 minutes. Reconnecting invalidates open views and outstanding references from the previous configuration. Uninstall the app or remove the repository from the installation to revoke access.

## Run and verify

1. An issue editor saves a criterion such as “The exported inventory includes a currency for each price.” The revision identifies its text and designated repository, workflow, branch and job.
2. **Run in GitHub:** choose **Prepare reference for GitHub**, use the issued reference when starting the workflow on the trusted branch, paste the run URL in Jira, and select **Verify run**. **Run from Jira:** select **Run from Jira**, wait for the designated job, then select **Verify run** using the populated URL. After an interrupted dispatch, refresh and check GitHub for the issued reference before starting another run.
3. Inspect the checked criterion, current and checked revisions, exact commit, job conclusion and run attempt. A later criterion edit leaves a late result attached to the original text. Preparing a newer reference for the current criterion requires evidence for that reference. An unavailable provider leaves the stored observation available. A queued job may require a later refresh and verification.
4. An authorized reviewer records acceptance. The resolver rechecks the latest provider attempt, native classification, project configuration, issue version and Jira permissions. Reopen the issue to inspect the actor, criterion, policy and run attempt. With one designated check, All and Any both require its current pass.

## Development verification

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

The installed development panel retained its verified project connection after the upgrade to 6.0.0. The public reviewer rejected an unsigned `POST /classify` with HTTP 401. The signed issue-panel request returned the native `missing` decision for a newly saved criterion.

The pilot used a temporary HTTPS tunnel to the Ubuntu reviewer. Ubuntu could not reach Atlassian's signing-key host directly during the rehearsal. A loopback CONNECT proxy on Windows restricted to that hostname and port 443 allowed Node to retrieve the public keys over end-to-end TLS. The adapter continued to check the Forge token. A healthy public ingress alone does not establish that the adapter can retrieve signing keys.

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
| Failure, skipped/cancelled jobs, rerun, provider outage | Passed with simulated provider responses | Unverified |
| Record acceptance and reopen the issue | Passed with simulated authorization and conditional storage | Passed in a fresh browser window. The persisted timestamp, reviewer account, revised criterion, revision, effective policy, commit, run, attempt and outcome matched the original decision. |
| Reject an acceptance after permissions, criterion or project settings change | Passed with simulated authorization and conditional storage | Unverified for the GitHub workflow |

On December 9, 2026, a fresh development issue initially showed missing evidence and empty acceptance history. GitHub recorded the start of the designated job for criterion A at 17:16:31 UTC. Jira had finished saving criterion B by 17:16:54. A direct GitHub API read at 17:17:12 still showed the same job in progress without a completion timestamp. GitHub recorded success at 17:18:34. Importing the completed run showed A's text, revision, commit and attempt alongside B's different current revision.

All ten Forge/domain tests passed on Windows. The HTTP suite passed all six tests with the native compiler on Ubuntu, including authenticated ordering and classification. On Windows the same suite passed four and skipped the two native checks. Forge accepted the development deployment with the remote-origin change approved. The approved Intent retained semantic hash `ab1f41873ff26d749c3e1836d540a52342e83d275cc280bb8aa9311a256ddd65`.
