import { invoke, router } from '@forge/bridge';
import './team-panel.js';
import {explainReview} from './open-review.js';
import {applyPresentation,formRequests,updateDraft} from './presentation.js';
import { mountActionPanel } from '@evmlord/kelft-forge-binding';

const el = id => document.getElementById(id);
async function refreshRelatedWork() {
  const button = el('related-refresh');
  button.disabled = true;
  el('related-items').replaceChildren();
  el('related-label').textContent = 'Loading related work…';
  try {
    const {label, items} = await invoke('review', {action:'relatedWork'});
    el('related-label').textContent = label;
    for (const item of items) {
      const row = document.createElement('li');
      const link = document.createElement('a');
      link.textContent = [item.key, item.title].filter(Boolean).join(' — ');
      link.href = item.url;
      link.onclick = event => { event.preventDefault(); router.open(item.url); };
      row.append(link);
      el('related-items').append(row);
    }
  } catch {
    el('related-label').textContent = 'Could not load related work.';
  } finally { button.disabled = false; }
}
el('related-refresh').onclick = refreshRelatedWork;
refreshRelatedWork();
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
