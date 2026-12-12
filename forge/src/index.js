import {decide, presentHistory} from './rules.mjs';
import {panelTransition} from './panel-transition.mjs';
import Resolver from '@forge/resolver';
import { conditionalRecords } from '@evmlord/kelft-forge-binding/storage';
import {linkedWork} from './related-work.mjs';
import api, { getAppContext, invokeRemote, route } from '@forge/api';
import { kvs, Filter, FilterConditions } from '@forge/kvs';
import { ledger, change } from './ledger.mjs';
import { teamReview } from './team.mjs';
import {orderingDecision, readReview} from './agent-review.mjs';

async function jira(path, options) {
  const res = await api.asUser().requestJira(path, options);
  if (!res.ok) throw new Error('Jira could not confirm access to this issue.');
  return res.json();
}

async function native(path, body) {
  const res = await invokeRemote('reviewer', { path, method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body) });
  if (!res.ok) throw new Error('Native reviewer unavailable. Retry the review.');
  return res.json();
}

function relatedWork(issue, resolverCloudId) {
  return linkedWork(issue, async () => {
    const sites = new Set(getAppContext().installation?.contexts.map(site => site.cloudId).filter(Boolean));
    const server = await api.asUser().requestJira(route`/rest/api/3/serverInfo`);
    if (!server.ok) throw new Error('Missing site context');
    const {baseUrl} = await server.json();
    return {cloudId:resolverCloudId || (sites.size === 1 ? [...sites][0] : null), queryKey:process.env.REVIEW_LEDGER_LINK_QUERY,
      siteUrl:baseUrl,
      request:(query, variables) => api.asUser().requestTeamworkGraph(query, variables, 'ReviewLedger_linkedIssues')};
  });
}
const resolver = new Resolver();
resolver.define('reviewTransition', async ({context,payload}) => {
  const id = context.extension?.issue?.id;
  if (!id || !context.accountId) throw new Error('Open the review inside a Jira issue.');
  await jira(route`/rest/api/3/issue/${id}?fields=id`);
  return panelTransition(payload.event);
});
const slots = conditionalRecords({kvs, Filter, FilterConditions}, 'github-review-record');
const records = {get:slots.get, set:slots.set, accept:slots.appendUnlessPresent, importCommit:slots.appendPair};
export const reviewAcceptance = payload => readReview(payload, {
  getIssue:key => jira(route`/rest/api/3/issue/${key}?fields=project`), store:kvs, records, native, relatedWork
});
resolver.define('review', async ({ context, payload }) => {
  const id = context.extension?.issue?.id;
  const actor = context.accountId;
  if (!actor || !id) throw new Error('Open the review inside a Jira issue.');
  async function accessibleIssue() {
    return jira(route`/rest/api/3/issue/${id}?fields=project`);
  }
  const issue = await accessibleIssue();
  if (payload.action === 'relatedWork') return relatedWork(issue, context.cloudId);
  const project = issue.fields.project.id;
  const log = ledger(kvs, issue.id);
  async function permissions(permission = 'EDIT_ISSUES') {
    const res = await jira(route`/rest/api/3/mypermissions?issueId=${id}&permissions=${permission}`);
    return res.permissions?.[permission]?.havePermission === true;
  }
  async function reviewer() {
    // Jira evaluates membership (including groups) as the invoking user.
    const roleId = process.env.REVIEWER_ROLE_ID;
    const result = await jira(route`/rest/api/3/expression/evaluate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expression: roleId ? 'user.getProjectRoles(project).map(r => r.id)' :
        'user.getProjectRoles(project).map(r => r.name)',
        context: { project: { id: Number(project) } } })
    });
    return Array.isArray(result.value) && result.value.includes(roleId ? Number(roleId) : 'Review Ledger Reviewer');
  }
  const services = {
    now: () => new Date().toISOString(),
    run: (currentRevision, candidate) => native('/ordering', { currentRevision, candidate }),
    classify: state => orderingDecision(native,state),
    async authorize(action) {
      const current = await accessibleIssue();
      if (current.fields.project.id !== project || !(action === 'accept' ? await reviewer() :
        await permissions(action === 'configure' ? 'ADMINISTER_PROJECTS' : 'EDIT_ISSUES'))) {
        throw new Error('You do not have permission for this action.');
      }
      if (action === 'accept') {
        const principal = await jira(route`/rest/api/3/myself`);
        if (principal.accountType !== 'atlassian' || principal.accountId !== actor) {
          throw new Error('Acceptance requires a signed-in human reviewer.');
        }
      }
    }
  };
  if (payload.workflow === 'github') {
    const result = await teamReview({store:kvs,records,project,issue:issue.id,actor,native,fetcher:api.fetch,
      authorize:services.authorize, capabilities:async () => {
        const [canEdit,canAccept,canConfigure] = await Promise.all([permissions(),reviewer(),permissions('ADMINISTER_PROJECTS')]);
        return {canEdit,canAccept,canConfigure};
      }},payload.action === 'beginLink' ? {...payload,workflow:payload.workflowFile} : payload) ?? {saved:true};
    if (payload.action === 'view') return {...result, presentation:decide('teamView', result)};
    if (payload.action === 'history') return presentHistory(result, 'github');
    if (payload.action === 'beginLink' || payload.action === 'finishLink') {
      return {...result, device:decide('deviceView',{userCode:result.userCode,saved:result.saved,retryAfter:result.retryAfter})};
    }
    return result;
  }
  if (payload.action === 'reviewEvidence') {
    return services.classify(await log.latest());
  }
  if (payload.action === 'history') {
    if (!Number.isSafeInteger(payload.cursor) || payload.cursor < 0) throw new Error('Invalid history cursor.');
    const records = [];
    let cursor = payload.cursor;
    while (cursor && records.length < 10) {
      const entry = await log.get(cursor);
      if (!entry?.acceptance) throw new Error('Invalid history cursor.');
      records.push(entry.acceptance);
      cursor = entry.acceptance.previous;
    }
    return presentHistory({records,cursor}, 'ordering');
  }
  if (payload.action !== 'view') {
    await change(log, payload, actor, services);
    return { saved: true };
  }
  const state = await log.latest();
  const [decision, canEdit, canAccept] = await Promise.all([services.classify(state), permissions(), reviewer()]);
  const view = { seq: state.seq, requirement: state.requirement, run: state.run, history: state.lastAcceptance,
    decision, canEdit, canAccept };
  return {...view, presentation:decide('orderingView', view)};
});

export const handler = resolver.getDefinitions();
