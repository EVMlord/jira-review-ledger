import {ledger} from './ledger.mjs';
import {teamReview} from './team.mjs';

export function orderingDecision(native, state) {
  return native('/classify', {currentRevision:state.requirement,
    checkedRevision:state.run?.revision ?? '-', outcome:state.run?.outcome ?? 'missing'});
}

function runFacts(run) {
  if (!run) return null;
  const {id, revision, outcome, attempt, url, sha} = run;
  return {id, revision, outcome, attempt, url, sha};
}

export async function readReview(input, {getIssue, store, records, native, relatedWork}) {
  const key = input.context?.jira?.issueKey || input.issueKey;
  if (typeof key !== 'string' || !/^[A-Z][A-Z0-9_]*-[1-9]\d*$/i.test(key))
    throw new Error('Provide a Jira issue key.');
  const {workflow,commit} = input;
  if (!['ordering','github'].includes(workflow)) throw new Error('Choose the ordering or github workflow.');
  if (commit != null && (workflow !== 'github' || typeof commit !== 'string' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)))
    throw new Error('Use a full GitHub commit SHA.');

  const issue = await getIssue(key);
  const identity = {issueKey:issue.key, workflow, ...(relatedWork && {relatedWork:await relatedWork(issue)}),
    humanAcceptance:'This tool evaluates evidence only. Human acceptance is recorded separately in Jira and has not been checked.'};
  if (workflow === 'ordering') {
    const state = await ledger(store, issue.id).latest();
    return {...identity, revision:state.requirement, decision:await orderingDecision(native,state),
      check:state.run?.check, evidence:runFacts(state.run)};
  }
  const view = await teamReview({store, records, project:issue.fields.project.id, issue:issue.id,
    capabilities:async () => ({}), native}, {action:'view', viewCommit:commit});
  const review = {...identity, criterion:view.criterion, revision:view.revision, policy:view.policy};
  if (view.rows) return {...review, commit:view.commit, eligible:view.eligible,
    checks:view.rows.map(({workflow,job,status,evidence}) => ({workflow,job,status,evidence:runFacts(evidence)}))};
  return {...review, decision:view.decision, check:view.config?.job, evidence:runFacts(view.evidence)};
}
