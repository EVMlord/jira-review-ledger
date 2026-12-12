# Inspect the public GitHub review

This is a synthetic support-queue demonstration, not a customer pilot. The code,
tests and GitHub runs are public. The Jira rehearsal used the judge installation
on `review-ledger-judge.atlassian.net`, issue KAN-5, with the **All** policy.

| Step | Public evidence | Jira result |
|---|---|---|
| Original requirement: preserve source order and exclude closed tickets | [Baseline run 48953891049](https://github.com/EVMlord/jira-review-ledger/actions/runs/48953891049), commit `e3765031` | Both checks Current. Changing the criterion to newest-first made this same successful run Stale. |
| New requirement, old implementation | [Run 48957474415](https://github.com/EVMlord/jira-review-ledger/actions/runs/48957474415), commit `968d0da5` | Integrity Current; ordering Failed. All did not permit acceptance. |
| Corrected implementation | [Run 48957662072](https://github.com/EVMlord/jira-review-ledger/actions/runs/48957662072), commit `ff2b0233` | Both checks Current. An authorized human recorded acceptance; reloading the issue retained the exact run, commit, requirement revision and policy. |

The changed requirement is: “Open support tickets are newest first; closed
tickets are excluded. Equal timestamps use ticket ID order.” The public tests
expect `SUP-103, SUP-104, SUP-101` and exclude closed `SUP-102`.

Acceptance Reviewer and a separately configured Rovo Studio verifier both
retrieved baseline run `48953891049`, checked revision
`865349d739e7c9472599c6d05095078d5a9b9c4c311bb8f5eb3954236fc52968`,
and current revision
`de52a86bb7b398247734b8bef6c19fa2c99d8162323f725cd2c9189096a14f82`.
The agents read evidence; eligibility does not itself record human acceptance.

The acceptance saved at `2026-12-12T09:28:02.371Z` refers to full commit
`ff2b0233247f6b827588d760ab2ac27224ad18c59ec7ad3e86a07f7e00c1216c`
and run `48957662072`, attempt 1. Reviewer account identifiers are omitted here.

## Limits of this evidence

The KAN-5 Graph omission was resolved on December 12 in production 4.5.0.
Graph stores the new edge as `LRQ-1 -> KAN-5`, whereas the original traversal
followed outgoing links only. The combined query includes both directions.
The authorized reviewer now sees and opens LRQ-1 from Review Ledger's own
Related work section. The restricted tester sees no private link and retains
the core GitHub review. The linked finding describes synthetic support-queue
data and the expected order; it is context, not an automatic acceptance veto.

These are maintainer-run checks. They do not establish independent customer
adoption, time saved, or unaided installation by a new administrator. Start with
the [judge quickstart](quickstart.md) to reproduce the included example, then
use the [GitHub guide](../../GITHUB-ACTIONS.md) for your own repository.
