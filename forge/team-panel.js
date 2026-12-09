import { invoke, router } from '@forge/bridge';

const el = id => document.getElementById(id);
let state;
let cursor;
let viewCommit;
const call = (action, data = {}) => invoke('review', {workflow:'github', action, ...data});
const describe = e => e.repository + ' / ' + e.job + ' · ' + e.sha + ' · run ' + e.id + ', attempt ' + e.attempt;

async function history() {
  const page = await call('history',{cursor});
  for (const a of page.records) {
    const item = document.createElement('li');
    item.textContent = [a.at, a.actor, a.criterion, 'Revision ' + a.revision,
      'Policy ' + a.policy + ' (' + (a.config.override === 'inherit' ? 'project' : 'repository') + ')',
      ...(a.rows ? ['Commit ' + a.commit,...a.rows.map(checkLine)] : [describe(a.evidence), a.evidence.conclusion])].join('\n');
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
  el('team-accept').disabled = !state.canAccept || dirty || !(state.eligible ?? (state.decision?.status === 'current'));
  if (state.config?.checks) {
    el('team-accept').disabled ||= el('commit-sha').value.trim() !== (state.commit ?? '');
    el('select-commit').disabled = false;
    for (const id of ['reference','dispatch','import-run']) el(id).disabled ||= !state.config.checks.length;
  }
}

function checkLine(row) {
  const evidence = row.evidence;
  return [row.workflow + ' / ' + row.job, row.status,
    ...(evidence ? [evidence.criterion, 'Checked revision ' + evidence.revision, describe(evidence), evidence.conclusion] : [])].join('\n');
}

async function view() {
  state = await call('view',{viewCommit});
  const c = state.config;
  el('repository-choice').hidden = !state.canEdit || !!state.criterion || state.repositories.length < 2;
  el('repository').replaceChildren(...state.repositories.map(r=>new Option(r.repo,r.repoId,false,r.repoId===c?.repoId)));
  el('checks-form').hidden = !c || !state.canConfigure;
  el('setup').hidden = !state.canConfigure;
  el('team-work').hidden = !c;
  el('connection').textContent = c ? [c.repo, c.branch, c.workflow, c.job,
    'Policy ' + state.policy + ' (' + (c.override === 'inherit' ? 'project default' : 'repository override') + ')'].join(' · ')
    : 'A Jira project administrator can connect a repository and designate its check.';
  if (!c) return;
  const checks = c.checks ?? [{workflow:c.workflow,job:c.job}];
  el('checks').value = checks.map(row=>row.workflow+' '+row.job).join('\n');
  el('project-default').value=c.projectPolicy;
  el('repo-override').value=c.override;
  el('commit-controls').hidden=!c.checks;
  if (c.checks) {
    el('connection').textContent=c.repo+' / '+c.branch+' / '+state.policy+' ('+(c.override==='inherit'?'project default':'repository override')+')';
    el('commit-sha').value=state.commit ?? '';
    const workflows=new Map(checks.map(row=>[row.workflowId,row.workflow]));
    el('selected-workflow').replaceChildren(...Array.from(workflows,([id,name])=>new Option(name,id)));
  }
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
  el('check-results').replaceChildren();
  if (state.rows) {
    el('decision').textContent=!state.commit ? 'Select the full commit to review.' :
      state.eligible ? 'The selected commit satisfies the effective policy.' : 'The selected commit does not satisfy the effective policy.';
    for (const row of state.rows) {
      const item=document.createElement('li');
      const detail=document.createElement('pre');
      detail.textContent=checkLine(row);
      item.append(detail);
      if (row.evidence) {
        const open=document.createElement('button');
        open.textContent='Open run attempt';
        open.onclick=()=>router.open(row.evidence.url);
        item.append(open);
      }
      el('check-results').append(item);
    }
  }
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
el('select-repository').onclick=()=>mutate('selectRepository',{repoId:Number(el('repository').value)});
el('select-commit').onclick=()=>{
  const sha=el('commit-sha').value.trim();
  if (!/^[a-f0-9]{40}$/.test(sha)) { el('team-message').textContent='Enter a full commit SHA.'; return; }
  if (state.canEdit) { viewCommit=undefined; return mutate('selectCommit',{sha}); }
  viewCommit=sha;
  return perform(view);
};
el('commit-sha').oninput=controls;
el('checks-form').onsubmit=event=>{
  event.preventDefault();
  const checks=el('checks').value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
    const parts=/^(\S+)\s+(.+)$/.exec(line);
    return {workflow:parts?.[1] ?? line,job:parts?.[2] ?? ''};
  });
  return mutate('checks',{checks,projectPolicy:el('project-default').value,override:el('repo-override').value});
};
el('reference').onclick = () => mutate('reference',{workflowId:Number(el('selected-workflow').value)});
el('dispatch').onclick = () => mutate('dispatch',{workflowId:Number(el('selected-workflow').value)});
el('import-run').onclick = () => mutate('import',{link:el('run-url').value.trim()});
el('team-accept').onclick = () => mutate('accept',state.config.checks ? {commit:state.commit,viewCommit} :
  {runId:state.evidence.id,attempt:state.evidence.attempt});
el('open-run').onclick = () => router.open(state.evidence.url);
el('team-refresh').onclick = () => perform(view);
el('team-more').onclick = () => perform(history);
perform(view);
