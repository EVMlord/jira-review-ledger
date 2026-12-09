import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewContext, decide, canImport} from '../src/rules.mjs';

const cfg = {repoId:9007199254740991, workflowId:12345678901, job:'build "release"', branch:'main',
  projectPolicy:'All', override:'inherit'};
const criterion = 'A\nB follows café and 😀.';
const hash = fields => createHash('sha256').update(JSON.stringify(fields)).digest('hex');

test('Kelft reproduces stored legacy, empty and multi-check revision preimages', () => {
  const single = hash([criterion,cfg.repoId,cfg.workflowId,cfg.job,cfg.branch]);
  const check = {workflowId:cfg.workflowId,job:cfg.job};
  assert.deepEqual(reviewContext(cfg,criterion),{policy:'All',revision:single});
  assert.equal(reviewContext({...cfg, checks:[check]},criterion).revision,single);
  assert.equal(reviewContext({...cfg, checks:[]},criterion).revision,hash([criterion,cfg.repoId,[],cfg.branch]));
  const checks = [check,{workflowId:12345678902,job:'job\tβ'}];
  const keys = checks.map(c=>JSON.stringify([c.workflowId,c.job]));
  assert.deepEqual(reviewContext({...cfg,checks,override:'Any'},criterion),{policy:'Any',revision:hash([criterion,cfg.repoId,keys,cfg.branch])});
});

test('selection respects historical commits, pending references and large counters', () => {
  const facts = {commit:'abc', revision:'current', legacy:{sha:'abc'}, latest:{issued:8000000000},
    pending:{revision:'current',seq:8000000001}};
  assert.deepEqual(decide('selection',facts),{source:'legacy',waiting:true});
  assert.deepEqual(decide('selection',{...facts,selected:{sha:'abc'},pending:null}),{source:'selected',waiting:false});
  assert.deepEqual(decide('selection',{...facts,commit:'other',pending:{revision:'old',seq:8000000002}}),{source:'latest',waiting:false});
  assert.equal(canImport({id:42,attempt:2,issued:8000000000},{id:42,attempt:1,issued:8000000000}),false);
  assert.equal(canImport({id:42,attempt:2,issued:8000000000},{id:43,attempt:1,issued:8000000001}),true);
});

test('Kelft returns an eligibility reason for denial, changed evidence and replay', () => {
  const facts = {authorized:true, selected:'abc', reviewed:'abc', eligible:true, workflow:'multi'};
  assert.equal(decide('acceptance',facts).disposition,'approved');
  assert.match(decide('acceptance',{...facts,authorized:false}).reason,/permission/);
  assert.equal(decide('acceptance',{...facts,alreadyRecorded:true}).disposition,'already-recorded');
  const observations=[{recorded:{jobId:42,workflowConclusion:'success'},fresh:{jobId:42,workflowConclusion:'failure'}}];
  assert.match(decide('acceptance',{...facts,observations}).reason,/changed/);
});

test('resolver uses the compiled panel transition for success, failure and retry', async () => {
  const {panelTransition} = await import('../src/panel-transition.mjs');
  const start = () => panelTransition({type:'review'}).commands;
  assert.ok(start().some(command => command.action === 'reviewEvidence'));
  const decision = {status:'stale',reason:'The check covered a different requirement revision.'};
  assert.ok(panelTransition({type:'decision',data:decision}).commands.some(command =>
    command.text?.includes(decision.reason) && command.pending === false));
  assert.ok(panelTransition({type:'error'}).commands.some(command => command.pending === false));
  assert.ok(start().some(command => command.action === 'reviewEvidence'));
  assert.throws(() => panelTransition({type:'decision',data:{...decision,status:'unknown'}}));
});

test('the Kelft views render multi-check results and preserve historical ordering labels', () => {
  const view = {config:{...cfg,checks:[]},repositories:[],criterion,rows:[],policy:'All',commit:'abc',eligible:false};
  const ops = decide('teamView',view);
  assert.match(ops.find(op => op.id === 'decision').value,/does not satisfy/);
  assert.deepEqual(ops.find(op => op.id === 'check-results').value,[]);
  assert.match(decide('historyLine',{workflow:'ordering',record:{at:'then',actor:'a',revision:'original',
    run:{check:'sort',candidate:'old',id:'r1'}}}),/Preserve original order against sort \/ old, run r1/);
});
