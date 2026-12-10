import { invoke } from '@forge/bridge';
import './team-panel.js';
import {explainReview} from './open-review.js';
import {applyPresentation,formRequests,updateDraft} from './presentation.js';
import { mountActionPanel } from '@evmlord/kelft-forge-binding';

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
  applyPresentation(state.presentation, undefined, (name,args) => {
    if (name === 'history') return perform(history);
    if (name === 'view') return perform(view);
    return mutate(name,args);
  });
  el('history').replaceChildren();
  cursor = state.history;
  el('more').hidden = !cursor;
  if (cursor) await history();
}

const perform = formRequests({message:el('message'),feedback:KELFT_FORM_FEEDBACK.ordering,onError:() => { state = null; }});

function mutate(action, details) {
  return perform(async () => {
    await invoke('review', { action, request: crypto.randomUUID(), seq: state.seq, ...details });
    await view();
  });
}

el('refresh').onclick = () => perform(view);
el('explain-ordering').onclick = () => perform(() => explainReview('ordering'));
el('requirement').onchange = () => {
  if (state) updateDraft(state.presentation);
};
el('example').ontoggle = () => { if (el('example').open) perform(view); };
