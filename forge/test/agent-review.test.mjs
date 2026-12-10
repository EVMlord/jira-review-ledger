import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {orderingDecision,readReview} from '../src/agent-review.mjs';

const runner = fileURLToPath(new URL('../../remote/wasm-runner.mjs', import.meta.url));
const input = {issueKey:'KAN-6', workflow:'ordering'};
const getIssue = async key => ({id:'6',key,fields:{project:{id:'1'}}});
const native = async (_path,{currentRevision,checkedRevision,outcome}) => JSON.parse(execFileSync(process.execPath,
  [runner,'classify-http',currentRevision,checkedRevision,outcome],{encoding:'utf8'})).body;

test('ordering action returns the panel decision and same run across a criterion edit',async () => {
  for (const [requirement,outcome,status] of [
    ['original','pass','current'],['newest','pass','stale'],['original','fail','failed'],['original',null,'missing']
  ]) {
    const run = outcome && {revision:'original',outcome,id:'run-one',check:'ordering'};
    const state = {seq:1,requirement,run,lastAcceptance:0};
    const store = {get:async k => k === 'review-ledger:6:1' ? state : undefined};
    const result = await readReview({...input,issueKey:'OTHER-1',context:{jira:{issueKey:'KAN-6'}}},{getIssue,store,native});
    assert.equal(result.issueKey,'KAN-6');
    assert.deepEqual(result.decision,await orderingDecision(native,state));
    assert.equal(result.decision.status,status);
    assert.equal(result.revision,requirement);
    assert.match(result.humanAcceptance,/has not been checked/);
    assert.equal(result.evidence?.id,run?.id);
  }
});

test('unknown and inaccessible issues stop before storage or evaluation',async () => {
  for (const workflow of ['github','ordering']) {
    for (const issueKey of ['HIDDEN-1','UNKNOWN-99']) {
      await assert.rejects(readReview({issueKey,workflow},{getIssue:async () => {
        throw new Error('Jira could not confirm access to this issue.');
      }}),/could not confirm access/);
    }
  }
});

test('a remote failure cannot return a review or record acceptance',async () => {
  const deps = {getIssue,store:{get:async () => undefined},native:async () => {throw new Error('Native reviewer unavailable.');}};
  await assert.rejects(readReview({...input,action:'accept'},deps),/unavailable/);
});
