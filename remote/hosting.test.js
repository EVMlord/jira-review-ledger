import assert from 'node:assert/strict';
import test from 'node:test';
import { generateKeyPair, SignJWT } from 'jose';
import { mkdtemp, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReviewer } from './handler.js';
import { wasmReviewer } from './vercel-handler.js';
import { runClassifyHttp, runOrdering, runPolicy, runReviewer } from './test-support/native.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const app = 'ari:cloud:ecosystem::app/00000000-0000-4000-8000-000000000001';
const revision = 'a'.repeat(64), commit = 'b'.repeat(40);
const observation = outcome => ({revision, sha:commit, outcome});
const cases = [
  ['/review',{currentRevision:'rev-1'},200,{status:'current'}],
  ['/review',{currentRevision:'rev-2'},200,{status:'stale'}],
  ...['current','stale','failed','missing'].map((status,i) => ['/classify',{
    currentRevision:'newest', checkedRevision:['newest','original','newest','-'][i],
    outcome:['pass','pass','fail','missing'][i]},200,{status}]),
  ...['original','newest'].flatMap(currentRevision => ['original-v1','ordered-v2'].map(candidate =>
    ['/ordering',{currentRevision,candidate},200,{outcome:currentRevision==='newest' && candidate==='original-v1'?'fail':'pass'}])),
  ...['All','Any'].flatMap(policy => [
    ['/policy',{revision,commit,policy,observations:[]},200,{eligible:false,states:[]}],
    ['/policy',{revision,commit,policy,observations:[observation('pass'),observation('fail')]},200,
      {eligible:policy==='Any',states:['current','failed']}]]),
  ['/policy',{revision,commit:'b'.repeat(64),policy:'All',observations:
    Array.from({length:32},(_,i)=>({revision,sha:'b'.repeat(64),outcome:i===31?'fail':'pass'}))},200,
    {eligible:false,states:[...Array(31).fill('current'),'failed']}],
  ['/policy',{revision,commit:'b'.repeat(64),policy:'All',observations:
    [{revision,sha:commit,outcome:'pass'},{revision,sha:'b'.repeat(64),outcome:'pass'}]},200,
    {eligible:false,states:['stale','current']}],
  ...[39,41,63,65].flatMap(length => [
    ['/policy',{revision,commit:'b'.repeat(length),policy:'All',observations:[]},400,{error:'invalid_demo_input'}],
    ['/policy',{revision,commit,policy:'All',observations:[{revision,sha:'b'.repeat(length),outcome:'pass'}]},400,{error:'invalid_demo_input'}]]),
  ['/policy',{revision:'a'.repeat(40),commit,policy:'All',observations:[]},400,{error:'invalid_demo_input'}],
  ['/classify',{currentRevision:'original',checkedRevision:'-',outcome:'pass'},400,{error:'invalid_demo_input'}],
  ['/review','{',400,{error:'invalid_demo_input'}],
  ['/review','x'.repeat(257),413,{error:'input_too_large'}],
  ['/policy','x'.repeat(6145),413,{error:'input_too_large'}],
  ['/review',{},401,{error:'unauthorized'},'bad-token'],
];

test('a missing packaged runner returns the service execution error', async t => {
  const empty = await mkdtemp(join(tmpdir(),'review-empty-'));
  t.after(() => rm(empty,{recursive:true,force:true}));
  const keys = await generateKeyPair('RS256');
  const token = await new SignJWT({app:{id:app}}).setProtectedHeader({alg:'RS256'})
    .setIssuer('forge/invocation-token').setAudience(app).setIssuedAt().setExpirationTime('5m').sign(keys.privateKey);
  const handle = wasmReviewer(app,empty,keys.publicKey);
  const response = await handle({method:'POST',path:'/review',
    headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    body:[Buffer.from('{"currentRevision":"rev-1"}')]});
  assert.equal(response.status,502);
  assert.deepEqual(await response.json(),{error:'reviewer_unavailable'});
});

for (const native of [false,true]) {
  test(native ? 'native and Wasm return identical signed HTTP responses' : 'Wasm reviewer HTTP contract',
    {skip:native && !process.env.KELFT_BIN}, async t => {
      const keys = await generateKeyPair('RS256');
      const jwt = await new SignJWT({app:{id:app}}).setProtectedHeader({alg:'RS256'})
        .setIssuer('forge/invocation-token').setAudience(app).setIssuedAt().setExpirationTime('30m').sign(keys.privateKey);
      const wasm = wasmReviewer(app,root,keys.publicKey);
      let cli;
      if (native) {
        const project = await mkdtemp(join(tmpdir(),'review-host-parity-'));
        t.after(() => rm(project,{recursive:true,force:true}));
        for (const name of ['review','ordering','classify-http','policy']) {
          await copyFile(join(root,'..',name+'.kelft'),join(project,name+'.kelft'));
        }
        const backend = fn => (...args) => fn(process.env.KELFT_BIN,project,...args);
        cli = createReviewer(app,backend(runReviewer),keys.publicKey,backend(runOrdering),backend(runPolicy),backend(runClassifyHttp));
      }
      for (const [path,input,status,expected,token=jwt] of cases) {
        const body = typeof input === 'string' ? input : JSON.stringify(input);
        const request = () => ({method:'POST',path,headers:{authorization:'Bearer '+token,'content-type':'application/json'},
          body:new Request('https://example.test'+path,{method:'POST',body}).body});
        const result = await wasm(request());
        assert.equal(result.status,status,path);
        assert.equal(result.headers.get('cache-control'),'no-store');
        const json = await result.json();
        for (const [key,value] of Object.entries(expected)) assert.deepEqual(json[key],value,path);
        if (cli) {
          const other = await cli(request());
          assert.equal(other.status,result.status,path);
          assert.deepEqual(await other.json(),json,path);
        }
      }
    });
}
