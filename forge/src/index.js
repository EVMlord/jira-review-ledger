import Resolver from '@forge/resolver';
import api, { invokeRemote, route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { ledger, change } from './ledger.mjs';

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

const resolver = new Resolver();
resolver.define('review', async ({ context, payload }) => {
  const id = context.extension?.issue?.id;
  const actor = context.accountId;
  if (!actor || !id) throw new Error('Open the review inside a Jira issue.');
  async function accessibleIssue() {
    return jira(route`/rest/api/3/issue/${id}?fields=project`);
  }
  const issue = await accessibleIssue();
  const project = issue.fields.project.id;
  const log = ledger(kvs, issue.id);
  async function permissions() {
    const res = await jira(route`/rest/api/3/mypermissions?issueId=${id}&permissions=EDIT_ISSUES`);
    return res.permissions?.EDIT_ISSUES?.havePermission === true;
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
    classify: state => native('/classify', { currentRevision: state.requirement,
      checkedRevision: state.run?.revision ?? '-', outcome: state.run?.outcome ?? 'missing' }),
    async authorize(action) {
      const current = await accessibleIssue();
      if (current.fields.project.id !== project || !(action === 'accept' ? await reviewer() : await permissions())) {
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
    return { records, cursor };
  }
  if (payload.action !== 'view') {
    await change(log, payload, actor, services);
    return { saved: true };
  }
  const state = await log.latest();
  const [decision, canEdit, canAccept] = await Promise.all([services.classify(state), permissions(), reviewer()]);
  return { seq: state.seq, requirement: state.requirement, run: state.run, history: state.lastAcceptance,
    decision, canEdit, canAccept };
});

export const handler = resolver.getDefinitions();
