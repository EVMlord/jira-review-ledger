import { invoke } from '@forge/bridge';
import './team-panel.js';

const el = id => document.getElementById(id);
const labels = { original: 'Preserve original order', newest: 'Show newest first' };
let state;
let cursor;

async function history() {
  const page = await invoke('review', { action: 'history', cursor });
  for (const record of page.records) {
    const item = document.createElement('li');
    item.textContent = record.at + ' · ' + record.actor + ' accepted ' + labels[record.revision] +
      ' against ' + record.run.check + ' / ' + record.run.candidate + ', run ' + record.run.id;
    el('history').append(item);
  }
  cursor = page.cursor;
  el('more').hidden = !cursor;
}

async function view() {
  state = await invoke('review', { action: 'view' });
  el('requirement').value = state.requirement;
  el('result').textContent = state.decision.status + ' — ' + state.decision.reason;
  const run = state.run;
  el('evidence').textContent = run ? [
    'Checked requirement: ' + labels[run.revision],
    'Check: ' + run.check + ' / ' + run.candidate,
    'Run: ' + run.id + ' at ' + run.at,
    'Expected: [' + run.expected.join(', ') + ']',
    'Observed: [' + run.observed.join(', ') + ']'
  ].join('\n') : '';
  el('requirement').disabled = el('save').disabled = el('run').disabled = !state.canEdit;
  el('accept').disabled = !state.canAccept || state.decision.status !== 'current';
  el('history').replaceChildren();
  cursor = state.history;
  el('more').hidden = !cursor;
  if (cursor) await history();
}

async function perform(work) {
  el('controls').disabled = true;
  el('message').textContent = 'Loading review…';
  try {
    await work();
    el('message').textContent = '';
  } catch (error) {
    el('message').textContent = error.message || 'Review unavailable. Refresh to try again.';
    state = null;
    for (const id of ['save','run','accept']) el(id).disabled = true;
    el('result').textContent = '';
  } finally { el('controls').disabled = false; }
}

function mutate(action, details) {
  return perform(async () => {
    await invoke('review', { action, request: crypto.randomUUID(), seq: state.seq, ...details });
    await view();
  });
}

el('refresh').onclick = () => perform(view);
el('save').onclick = () => mutate('edit', { choice: el('requirement').value });
el('run').onclick = () => mutate('run', { candidate: el('candidate').value });
el('accept').onclick = () => mutate('accept', { runId: state.run.id });
el('requirement').onchange = () => {
  const unsaved = state && state.requirement !== el('requirement').value;
  el('run').disabled = unsaved || !state?.canEdit;
  el('accept').disabled = unsaved || !state?.canAccept || state?.decision.status !== 'current';
  el('message').textContent = unsaved ? 'Save the ordering change before reviewing it.' : '';
};
el('more').onclick = () => perform(history);
el('example').ontoggle = () => { if (el('example').open) perform(view); };
