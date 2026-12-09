import { invoke } from '@forge/bridge';
import './team-panel.js';
import {applyPresentation} from './presentation.js';
import { mountActionPanel } from 'kelft-forge-binding';

const el = id => document.getElementById(id);
let state;
let cursor;
const resetReview = mountActionPanel({
  button: el('review-evidence'), output: el('review-decision'), startEvent: 'review',
  transition: (_state,event) => invoke('reviewTransition',{event}),
  actions: {reviewEvidence: () => invoke('review', {action:'reviewEvidence'})}
});

async function history() {
  const page = await invoke('review', { action: 'history', cursor });
  for (const line of page.lines) {
    const item = document.createElement('li');
    item.textContent = line;
    el('history').append(item);
  }
  cursor = page.cursor;
  el('more').hidden = !cursor;
}

async function view() {
  resetReview();
  state = await invoke('review', { action: 'view' });
  applyPresentation(state.presentation);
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
