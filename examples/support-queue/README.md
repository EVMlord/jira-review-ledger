# Support queue release example

**Rehearsal baseline:** this revision implements and tests source order for open tickets. The newest-first behavior described below is the target of the subsequent requirement change.

This is an inspectable sample application, not a customer deployment. It models a support lead reviewing a queue change: newer customer escalations must appear before older unresolved tickets, and closed tickets must stay excluded.

Run the real behavioral tests with Node 24:

```sh
node --test examples/support-queue/queue.test.mjs
```

The [implementation](queue.mjs) filters open tickets, sorts newest first, and uses the ticket ID to break timestamp ties. The tests cover the queue order, exclusion of closed work, preservation of input, empty results and timezone-equivalent timestamps.

## Use in Review Ledger

Publish [support-queue.yml](../../.github/workflows/support-queue.yml) on the repository's default branch before dispatching it. Configure these two designated checks, the actual trusted branch, and **All** as the policy:

```text
support-queue.yml Support queue ordering
support-queue.yml Support queue integrity
```

Ordering tests the escalation order and timestamp tie-break. Integrity tests closed-ticket exclusion and preservation of the input. Both must pass; a green integrity job cannot override an ordering failure. The workflow preserves Jira's review reference in its run name and checks out the exact run commit. Its checkout is specific to this repository's SHA-256 object format; a conventional SHA-1 repository can use `actions/checkout` instead.

Use the [GitHub connection guide](../../GITHUB-ACTIONS.md) to issue a reference, run the workflow, import its URL and record a human acceptance. Copy the full commit hash; do not truncate it to 40 characters.

## Recording the requirement-change story

Capture distinct, inspectable commits and runs for these steps; do not present local tests as hosted evidence:

1. Baseline: open tickets preserve arrival order, with tests for that approved criterion. Import its passing GitHub run into a new Jira review.
2. Save the new criterion: "Open support tickets are newest first; closed tickets are excluded." The existing pass becomes stale without changing its run ID.
3. Change the order assertion to the new expected result while retaining the old implementation. Run and import the failure. Show the actual assertion difference.
4. Apply the newest-first implementation and run the checks again. Import the passing result for that exact commit, record acceptance, reload Jira and compare the saved run and commit.

The files here contain the corrected implementation. The baseline, failing and corrected public runs and the Jira acceptance still need to be recorded; this document does not claim that rehearsal has passed.

Link a Jira finding titled **Newest escalation is buried below older tickets**. Include reproduction steps and expected order. Open it from Related work to show why the criterion changed. A restricted tester must not see the private finding, but must retain access to the core review. Graph context helps a person interpret the evidence; it does not automatically veto acceptance.
