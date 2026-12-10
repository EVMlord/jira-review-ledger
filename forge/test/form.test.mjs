import test from 'node:test';
import assert from 'node:assert/strict';
import {decide} from '../src/rules.mjs';
import {formRequests,updateDraft} from '../presentation.js';

test('ordering edits disable run and acceptance immediately and restore the saved view', () => {
  const commands = decide('orderingView',{requirement:'original',decision:{status:'current',reason:'OK'},canEdit:true,canAccept:true});
  const controls = {requirement:{value:'newest'},run:{},accept:{},message:{}};
  const original = globalThis.document;
  try {
    globalThis.document = {getElementById:id => controls[id]};
    updateDraft(commands);
    assert.equal(controls.run.disabled,true);
    assert.equal(controls.accept.disabled,true);
    assert.match(controls.message.textContent,/Save/);
    controls.requirement.value = 'original';
    updateDraft(commands);
    assert.equal(controls.accept.disabled,false);
    assert.equal(controls.message.textContent,'');
  } finally {
    if (original) globalThis.document = original;
    else delete globalThis.document;
  }
});

test('a delayed request excludes a second action and a failed request enables retry', async () => {
  const feedback = decide('formFeedback',{workflow:'github'});
  const controls = {team:{},'team-refresh':{},'team-message':{}};
  const previous = globalThis.document;
  try {
    globalThis.document = {getElementById:id => controls[id]};
    const perform = formRequests({message:controls['team-message'],feedback});
    let finish;
    const first = perform(() => new Promise(resolve => {finish = resolve;}));
    assert.equal(controls.team.disabled,true);
    let calls = 0;
    await perform(() => { calls++; });
    assert.equal(calls,0);
    finish();
    await first;
    assert.equal(controls.team.disabled,false);
    await perform(() => {throw new Error('Unavailable');});
    assert.equal(controls.team.disabled,true);
    assert.equal(controls['team-refresh'].disabled,false);
    await perform(() => {calls++;});
    assert.equal(calls,1);
    assert.equal(controls['team-message'].textContent,'');
  } finally {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  }
});
