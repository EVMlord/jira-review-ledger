import { invoke, router } from '@forge/bridge';

const el = id => document.getElementById(id);
let state;
let cursor;
const call = (action, data = {}) => invoke('review', {workflow:'github', action, ...data});
const describe = e => e.repository + ' / ' + e.job + ' · ' + e.sha + ' · run ' + e.id + ', attempt ' + e.attempt;

async function history() {
  const page = await call('history',{cursor});
  for (const a of page.records) {
    const item = document.createElement('li');
    item.textContent = [a.at, a.actor, a.criterion, 'Revision ' + a.revision,
      'Policy ' + a.policy + ' (' + (a.config.override === 'inherit' ? 'project' : 'repository') + ')',
      describe(a.evidence), a.evidence.conclusion].join('\n');
    el('team-history').append(item);
  }
  cursor = page.cursor;
  el('team-more').hidden = !cursor;
}

function controls() {
  const dirty = el('criterion').value.trim() !== state.criterion;
  el('save-criterion').disabled = !state.canEdit || !dirty;
  for (const id of ['reference','dispatch','import-run'])
    el(id).disabled = !state.canEdit || dirty || !state.revision;
  el('team-accept').disabled = !state.canAccept || dirty || state.decision?.status !== 'current';
}

async function view() {
  state = await call('view');
  const c = state.config;
  el('setup').hidden = !state.canConfigure;
  el('team-work').hidden = !c;
  el('connection').textContent = c ? [c.repo, c.branch, c.workflow, c.job,
    'Policy ' + state.policy + ' (' + (c.override === 'inherit' ? 'project default' : 'repository override') + ')'].join(' · ')
    : 'A Jira project administrator can connect a repository and designate its check.';
  if (!c) return;
  const fields = el('connection-form').elements;
  for (const name of ['repo','branch','workflow','job','projectPolicy','override']) fields[name].value = c[name];
  fields.dispatch.checked = c.dispatch;
  el('criterion').value = state.criterion;
  el('criterion').disabled = !state.canEdit;
  el('dispatch').hidden = !c.dispatch;
  el('issued').textContent = state.reference ? 'Issued reference: ' + state.reference : '';
  if (state.runId) el('run-url').value = 'https://github.com/' + c.repo + '/actions/runs/' + state.runId;
  el('decision').textContent = state.decision ? state.decision.status + ' — ' + state.decision.reason : 'Save a criterion to start a review.';
  const e = state.evidence;
  el('details').textContent = e ? ['Checked criterion: ' + e.criterion, 'Checked revision: ' + e.revision,
    'Current revision: ' + state.revision, describe(e), 'Designated job: ' + e.conclusion].join('\n') : '';
  el('open-run').hidden = !e;
  el('team-history').replaceChildren();
  cursor = state.history;
  el('team-more').hidden = !cursor;
  if (cursor) await history();
  controls();
}

async function perform(fn) {
  el('team').disabled = el('team-refresh').disabled = true;
  el('team-message').textContent = 'Loading team review…';
  try {
    await fn();
    el('team-message').textContent = '';
    el('team').disabled = false;
  } catch (error) {
    el('team-message').textContent = (error.message || 'Review unavailable.') + ' Refresh the team review before retrying.';
  } finally { el('team-refresh').disabled = false; }
}

function mutate(action, data = {}) {
  return perform(async () => {
    await call(action, {seq:state.seq,configId:state.config?.id ?? null,...data});
    await view();
  });
}
el('connection-form').onsubmit = async event => {
  event.preventDefault();
  const form = event.target;
  const values = Object.fromEntries(new FormData(form));
  values.dispatch = form.elements.dispatch.checked;
  await perform(async () => {
    const {workflow:workflowFile,...connection} = values;
    const result = await call('beginLink',{...connection,workflowFile,seq:state.seq,configId:state.config?.id ?? null});
    handle = result.handle;
    el('device-prompt').hidden = false;
    el('device-code').textContent = 'Authorize this connection on GitHub using code ' + result.userCode;
  });
};
let handle;
el('github-signin').onclick = () => router.open('https://github.com/login/device');
el('finish-link').onclick = () => perform(async () => {
  const result = await call('finishLink',{handle,seq:state.seq,configId:state.config?.id ?? null});
  if (!result.saved) {
    el('device-code').textContent = el('device-code').textContent.split(' / ')[0] + ' / Check again in ' + result.retryAfter + ' seconds.';
    return;
  }
  handle = null;
  el('device-code').textContent = '';
  el('device-prompt').hidden = true;
  await view();
});
el('criterion').oninput = controls;
el('save-criterion').onclick = () => mutate('criterion',{text:el('criterion').value});
el('reference').onclick = () => mutate('reference');
el('dispatch').onclick = () => mutate('dispatch');
el('import-run').onclick = () => mutate('import',{link:el('run-url').value.trim()});
el('team-accept').onclick = () => mutate('accept',{runId:state.evidence.id,attempt:state.evidence.attempt});
el('open-run').onclick = () => router.open(state.evidence.url);
el('team-refresh').onclick = () => perform(view);
el('team-more').onclick = () => perform(history);
perform(view);
