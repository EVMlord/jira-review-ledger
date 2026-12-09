# Review a team's GitHub Actions check in Jira

This increment supports one connected repository and one designated job per Jira project, and one team criterion per issue. The task filter quickstart and its existing acceptance history remain accessible in the same panel.

## Repository owner setup

1. Use a dedicated GitHub App for the project. Give it **Contents: read** and **Actions: read**. For teams that want to start the workflow from Jira, grant **Actions: write** and have the installation owner approve that permission. Install the app on the selected repository. Save its app ID, installation ID and PEM private key for the Jira project administrator. Keep the key out of chat, Git, screenshots and logs.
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
3. In the issue panel open **Project connection settings** as a Jira project administrator. Enter the repository, workflow filename, exact job name and branch. Set the project policy and optional repository override. Supply the IDs and dedicated PEM. Enable dispatch only when granted by the owner. Saving checks the connection and requests a token scoped to that repository. Jira users with issue access will see the designated evidence and commit metadata. GitHub enforces its own access when opening the run link.

Forge stores the project credential in installation-scoped secret storage. Only the backend signs the GitHub App assertion. It requests short-lived installation tokens from api.github.com. The native reviewer receives opaque criterion revisions and the outcome. Re-saving connection settings invalidates open views and outstanding references from the previous configuration. To revoke access at the provider, uninstall the dedicated GitHub App or revoke its key.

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

Deploy the updated remote adapter as well as the Forge app. The adapter now accepts SHA-256 revisions through its existing authenticated classify route. The Forge deployment introduces the github-review-record entity and api.github.com backend egress. Install the development upgrade before opening the team panel.

For the live delayed-result test, issue a reference for criterion A and start the workflow. Edit the text to B before verifying its result. A passing job must appear as stale with A still visible. Prepare another reference for B, verify a passing run and reopen its human decision. Exercise both entry paths, a wrong run link, a provider failure, a duplicate import and a GitHub rerun.

## Pilot evidence

Live Jira-to-GitHub verification is pending on an owner-authorized repository.

| Scenario | Local evidence | Installed Jira + GitHub |
|---|---|---|
| Issue reference, run in GitHub and import | Passed with a simulated provider | Unverified |
| Dispatch from Jira and record the exact returned ID; deny dispatch for a read-only connection | Passed with a simulated provider | Unverified |
| Late pass after editing the criterion | Passed with immutable reference snapshots and separately with native Kelft classification over authenticated HTTP | Unverified |
| Wrong repository, workflow, ref, job or reference | Passed rejection cases | Unverified |
| Failure, skipped/cancelled jobs, rerun, duplicate import, provider outage | Passed with simulated provider responses | Unverified |
| Accept, read history and reject changed permissions, criterion or project settings | Passed with simulated authorization and conditional storage | Unverified |

On Windows the seven Forge/domain test groups and all six remote HTTP test groups passed. The browser bundle and backend module bundle built. Forge lint reported zero errors, zero warnings and a required major-version approval for egress. The approved Intent retained semantic hash `ab1f41873ff26d749c3e1836d540a52342e83d275cc280bb8aa9311a256ddd65`.
