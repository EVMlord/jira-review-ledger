import test from 'node:test';
import assert from 'node:assert/strict';
import {decide} from '../src/rules.mjs';
import {applyPresentation,formRequests,updateDraft} from '../presentation.js';
import {readFileSync,readdirSync} from 'node:fs';
import {githubRequest} from '../github-request.mjs';

test('browser facts cannot replace the GitHub resolver discriminator',()=>{
  assert.deepEqual(githubRequest('browserState',{workflowSelected:false,workflow:false,action:'edit'}),
    {workflowSelected:false,workflow:'github',action:'browserState'});
});

test('integrated Kelft browser gate matches all accepted native fixtures',()=>{
  const directory=new URL('../../github-browser/fixtures/',import.meta.url);
  for(const name of readdirSync(directory)) {
    const fixture=JSON.parse(readFileSync(new URL(name,directory)));
    const [session,configure,repository,branch,workflow,checks,sha]=fixture.args;
    const result=decide('browserState',{session,configure:configure==='true',repository:repository==='true',
      branch:branch==='true',workflow:workflow==='true',checks:checks==='true',sha});
    const lines=fixture.stdout.trimEnd().split('\n');
    assert.deepEqual(result,{step:lines[0],canBrowse:lines[1]==='true',canSave:lines[2]==='true',canSelect:lines[3]==='true',sha},name);
  }
});

test('compiled GitHub form submits full SHA-1 and SHA-256 identities for selection and preview', () => {
  const previous = globalThis.document;
  const controls = {'commit-sha':{value:''},'select-commit':{}};
  try {
    globalThis.document = {getElementById:id => controls[id]};
    for (const canEdit of [true,false]) {
      const command = decide('teamView', {canEdit,config:{checks:[]},repositories:[],rows:[]})
        .find(op => op.id === 'select-commit' && op.property === 'action');
      const submitted = [];
      const rejected = [];
      applyPresentation([command], null, (action,args) => submitted.push({action,args}), message => rejected.push(message));
      for (const length of [40,64]) {
        controls['commit-sha'].value = 'a'.repeat(length);
        controls['select-commit'].onclick();
        assert.deepEqual(submitted.at(-1), {action:canEdit?'selectCommit':'previewCommit',args:{sha:'a'.repeat(length)}});
      }
      for (const invalid of ['a'.repeat(39),'a'.repeat(41),'a'.repeat(63),'a'.repeat(65),'z'.repeat(64)]) {
        controls['commit-sha'].value = invalid;
        controls['select-commit'].onclick();
      }
      assert.equal(submitted.length,2);
      assert.equal(rejected.length,5);
    }
  } finally {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  }
});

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
