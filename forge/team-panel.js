import {applyPresentation,formRequests,updateDraft} from './presentation.js';
import { invoke, router } from '@forge/bridge';
import {explainReview} from './open-review.js';
import {githubPicker} from './github-picker.js';
import {githubRequest} from './github-request.mjs';

const el = id => document.getElementById(id);
let state;
let cursor;
let viewCommit;
const call = (action, data = {}) => invoke('review', githubRequest(action,data));

async function history() {
  const page = await call('history',{cursor});
  for (const line of page.lines) {
    const item = document.createElement('li');
    item.textContent = line;
    el('team-history').append(item);
  }
  cursor = page.cursor;
  el('team-more').hidden = !cursor;
}

function controls() {
  if (state) updateDraft(state.presentation);
}

async function view() {
  state = await call('view',{viewCommit});
  applyPresentation(state.presentation, url => router.open(url), (action,args) => {
    if (action === 'history') return perform(history);
    if (action === 'view') return perform(view);
    if (action === 'previewCommit') { viewCommit = args.sha; return perform(view); }
    if (action === 'selectCommit') viewCommit = undefined;
    return mutate(action,action === 'accept' && viewCommit ? {...args,viewCommit} : args);
  }, message => { el('team-message').textContent = message; });
  picker.refreshGate();
  if (!state.config) return;
  el('team-history').replaceChildren();
  cursor = state.history;
  el('team-more').hidden = !cursor;
  if (cursor) await history();
  controls();
}

const perform = formRequests({message:el('team-message'),feedback:KELFT_FORM_FEEDBACK.github});

function mutate(action, data = {}) {
  return perform(async () => {
    const result = await call(action, {seq:state.seq,configId:state.config?.id ?? null,...data,
      ...(action === 'finishLink' ? {handle} : {})});
    if (result?.device) {
      if (result.handle) handle = result.handle;
      if (result.device.saved) handle = null;
      for (const {id,property,value} of result.device.commands) {
        if (property === 'suffix') el(id).textContent = el(id).textContent.split(' / ')[0] + value;
        else applyPresentation([{id,property,value}]);
      }
      if (!result.device.saved) return;
    }
    await view();
  });
}
let handle;
el('criterion').oninput = controls;
el('commit-sha').oninput=controls;
el('team-refresh').onclick = () => perform(view);
el('explain-github').onclick = () => perform(() => explainReview('github',state?.commit));

const picker=githubPicker({call,mutate,getState:()=>state});
perform(view);
