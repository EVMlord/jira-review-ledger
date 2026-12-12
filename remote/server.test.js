import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPair, SignJWT } from 'jose';
import { buildServer } from './server.js';
import { collect, runReviewer as productionReviewer } from './reviewer.js';
import { runReviewer, runOrdering, runPolicy, runClassifyHttp } from './test-support/native.js';
import { execute } from '../packages/kelft-forge/worker.mjs';

const app = 'ari:cloud:ecosystem::app/00000000-0000-4000-8000-000000000001';
const issuer = 'forge/invocation-token';
const keys = await generateKeyPair('RS256');
const expected = [
  ['rev-1', {status: 'current', reason: 'The check passed for the current requirement revision.'}],
  ['rev-2', {status: 'stale', reason: 'The check covered a different requirement revision.'}]
];

function token(claims = {}, key = keys.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ app: {id: app}, iss: issuer, aud: app, iat: now, exp: now + 300, ...claims })
    .setProtectedHeader({ alg: 'RS256' }).sign(key);
}

test('production HTTP rejects a stalled native child at its 18-second deadline', async t => {
  const project = await mkdtemp(join(tmpdir(), 'ledger-deadline-'));
  t.after(() => rm(project, {recursive:true, force:true}));
  // Node consumes this extensionless script as "node run ...", simulating a stuck compiler.
  await writeFile(join(project, 'run'), 'setTimeout(() => {}, 60000);');
  const post = await endpoint(t, (...args) => productionReviewer(process.execPath, project, ...args));
  const jwt = await token();
  const start = performance.now();
  const response = await post(jwt, '{"currentRevision":"rev-1"}');
  const elapsed = performance.now() - start;
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {error:'reviewer_unavailable'});
  assert.ok(elapsed >= 17500 && elapsed < 45000, `deadline took ${elapsed}ms`);
});

async function endpoint(t, review, ordering, policy, classifyHttp, judgeAppId) {
  const server = buildServer(app, review, keys.publicKey, ordering, policy, classifyHttp, judgeAppId);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  return async (jwt, body, type = 'application/json', path = '/review') => {
    const headers = { 'content-type': type };
    if (jwt) headers.authorization = 'Bearer ' + jwt;
    return fetch(url + path, { method: 'POST', headers, body });
  };
}

test('judge and primary installations require their own signed audience', async t => {
  const judge = app.slice(0,-1) + '2';
  const post = await endpoint(t, () => JSON.stringify(expected[0][1]), undefined, undefined, undefined, judge);
  for (const [id,aud,status] of [[app,app,200],[judge,judge,200],[app,judge,401],[judge,app,401]]) {
    assert.equal((await post(await token({aud,app:{id}}),'{"currentRevision":"rev-1"}')).status,status);
  }
});

test('only authenticated requests for the expected app reach the reviewer', async t => {
  let calls = 0;
  const post = await endpoint(t, () => { calls++; });
  const other = await generateKeyPair('RS256');
  const now = Math.floor(Date.now() / 1000);
  for (const jwt of [null, 'invalid', await token({}, other.privateKey),
    await token({iss: 'other'}), await token({aud: 'other'}), await token({app: {id: 'other'}}),
    await token({exp: now - 1}), await token({exp: undefined}), await token({nbf: now + 300})]) {
    assert.equal((await post(jwt, '{"currentRevision":"rev-1"}')).status, 401);
  }
  assert.equal(calls, 0);
});

test('native ordering and classification over authenticated HTTP', {skip: !process.env.KELFT_BIN}, async t => {
  const project = await mkdtemp(join(tmpdir(), 'ledger-ordering-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  for (const file of ['ordering.kelft', 'review.kelft', 'classify-http.kelft']) {
    await copyFile(new URL('../' + file, import.meta.url), join(project, file));
  }
  const compiler = process.env.KELFT_BIN;
  const post = await endpoint(t, (...args) => runReviewer(compiler, project, ...args),
    (...args) => runOrdering(compiler, project, ...args), undefined,
    (...args) => runClassifyHttp(compiler, project, ...args));
  async function call(path, input) {
    const res = await post(await token(), JSON.stringify(input), 'application/json', path);
    assert.equal(res.status, 200);
    return res.json();
  }
  for (const [currentRevision, candidate, expectedOrder, observed, outcome] of [
    ['original','original-v1',['A','C'],['A','C'],'pass'],
    ['newest','original-v1',['C','A'],['A','C'],'fail'],
    ['newest','ordered-v2',['C','A'],['C','A'],'pass']
  ]) {
    assert.deepEqual(await call('/ordering', {currentRevision, candidate}), {expected:expectedOrder, observed, outcome});
  }
  for (const [currentRevision, checkedRevision, outcome, status] of [
    ['original','-','missing','missing'], ['original','original','pass','current'],
    ['newest','original','pass','stale'], ['newest','newest','fail','failed'], ['newest','newest','pass','current'],
    ['a'.repeat(64),'a'.repeat(64),'pass','current'], ['b'.repeat(64),'a'.repeat(64),'pass','stale']
  ]) assert.equal((await call('/classify', {currentRevision,checkedRevision,outcome})).status, status);
  const invalid = await post(await token(), JSON.stringify({currentRevision:'original',checkedRevision:'-',outcome:'pass'}), 'application/json', '/classify');
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), {error:'invalid_demo_input'});
});

test('Review evidence renders the same decision as the public CLI', {
  skip: !process.env.KELFT_BIN || !process.env.REVIEW_PANEL_WASM
}, async t => {
  const project = await mkdtemp(join(tmpdir(), 'ledger-roundtrip-'));
  t.after(() => rm(project, {recursive:true, force:true}));
  for (const file of ['review.kelft', 'classify-http.kelft']) {
    await copyFile(new URL('../' + file, import.meta.url), join(project, file));
  }
  const binary = await readFile(process.env.REVIEW_PANEL_WASM);
  const dispatch = event => execute(binary, {schemaVersion:'0.2', state:{}, event});
  const compiler = process.env.KELFT_BIN;
  const post = await endpoint(t, undefined, undefined, undefined, (...args) => runClassifyHttp(compiler, project, ...args));
  for (const [currentRevision, status] of [['original','current'], ['newest','stale']]) {
    const request = await dispatch({type:'review'});
    assert.equal(request.commands[0].pending, true);
    assert.deepEqual(request.commands[1], {type:'invoke', action:'reviewEvidence'});
    const response = await post(await token(), JSON.stringify({currentRevision, checkedRevision:'original', outcome:'pass'}), 'application/json', '/classify');
    assert.equal(response.status, 200);
    const decision = await response.json();
    const cli = JSON.parse(await runReviewer(compiler, project, currentRevision, 'original', 'pass'));
    assert.deepEqual(decision, cli);
    assert.equal(cli.status, status);
    const result = await dispatch({type:'decision', data:decision});
    assert.deepEqual(result.commands, [{type:'render', pending:false, text:cli.status + ' — ' + cli.reason}]);
  }
  const failure = await dispatch({type:'error'});
  assert.equal(failure.commands[0].pending, false);
  assert.match(failure.commands[0].text, /retry/);
});

test('native policy over authenticated HTTP', {skip: !process.env.KELFT_BIN}, async t=>{
  const project=await mkdtemp(join(tmpdir(),'ledger-policy-'));
  t.after(()=>rm(project,{recursive:true,force:true}));
  for (const file of ['policy.kelft', 'review.kelft']) {
    await copyFile(new URL('../' + file, import.meta.url), join(project, file));
  }
  const post=await endpoint(t,null,null,(...args)=>runPolicy(process.env.KELFT_BIN,project,...args));
  for (const [policy,observations,eligible,states] of [
    ['All',[],false,[]],['Any',[],false,[]],
    ['All',['pass','fail'],false,['current','failed']],['Any',['pass','fail'],true,['current','failed']],
    ['All',['pass','other'],false,['current','stale']],['Any',['other','missing'],false,['stale','missing']],
    ['All',['pass','pass'],true,['current','current']]
  ]) {
    const revision='a'.repeat(64), commit='b'.repeat(40);
    const rows=observations.map(s=>({revision,sha:s==='other'?'c'.repeat(40):commit,outcome:s==='other'?'pass':s}));
    const res=await post(await token(),JSON.stringify({policy,revision,commit,observations:rows}),'application/json','/policy');
    assert.equal(res.status,200);
    assert.deepEqual(await res.json(),{eligible,states});
  }
});

test('bounded demo input rejects malformed or caller-supplied evidence', async t => {
  let calls = 0;
  const post = await endpoint(t, () => { calls++; });
  const jwt = await token();
  for (const body of ['{', 'null', '{}', '{"currentRevision":"rev-3"}',
    '{"currentRevision":"rev-1","outcome":"fail"}']) {
    assert.equal((await post(jwt, body)).status, 400);
  }
  assert.equal((await post(jwt, 'x'.repeat(257))).status, 413);
  assert.equal((await post(jwt, '{}', 'text/plain')).status, 415);
  assert.equal(calls, 0);
});

test('successful JSON is forwarded and execution errors have a separate HTTP result', async t => {
  const replies = [JSON.stringify(expected[0][1]), 'broken', '{"status":"approved","reason":"x"}',
    '{"status":"failed","reason":""}', new Error('private stderr')];
  const post = await endpoint(t, revision => {
    assert.equal(revision, 'rev-1');
    const next = replies.shift();
    if (next instanceof Error) throw next;
    return next;
  });
  const jwt = await token();
  const body = '{"currentRevision":"rev-1"}';
  const success = await post(jwt, body);
  assert.equal(success.status, 200);
  assert.deepEqual(await success.json(), expected[0][1]);
  while (replies.length) {
    const failure = await post(jwt, body);
    assert.equal(failure.status, 502);
    assert.deepEqual(await failure.json(), {error: 'reviewer_unavailable'});
  }
});

test('subprocess deadline, output cap and nonzero exit reject execution', async () => {
  for (const [source, deadline] of [
    ['setInterval(() => {}, 1000)', 100], ['process.stderr.write("x".repeat(4097))', 5000],
    ['process.exit(2)', 5000]
  ]) {
    await assert.rejects(collect(process.execPath, ['-e', source], {}, deadline), /execution failed/);
  }
});

test('native HTTP rehearsal with a locally signed token', {skip: !process.env.KELFT_BIN}, async t => {
  const project = await mkdtemp(join(tmpdir(), 'ledger-review-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  await copyFile(new URL('../review.kelft', import.meta.url), join(project, 'review.kelft'));
  const post = await endpoint(t, revision => runReviewer(process.env.KELFT_BIN, project, revision));
  const jwt = await token();
  for (const [currentRevision, decision] of expected) {
    const start = performance.now();
    const response = await post(jwt, JSON.stringify({currentRevision}));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), decision);
    t.diagnostic(currentRevision + ' HTTP round trip ' + Math.round(performance.now() - start) + ' ms');
  }
});
