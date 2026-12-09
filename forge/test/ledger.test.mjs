import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ledger, change } from '../src/ledger.mjs';

function installation() {
  const rows = new Map();
  return {
    get: async key => rows.get(key),
    set: async (key, value, options) => {
      assert.equal(options.keyPolicy, 'FAIL_IF_EXISTS');
      if (rows.has(key)) throw new Error('conflicting slot');
      rows.set(key, structuredClone(value));
    }
  };
}
const request = (seq, action, extra = {}) => ({ seq, action, request: randomUUID(), ...extra });
const services = {
  authorize: async () => {}, now: () => '2026-12-09T12:00:00Z',
  run: async () => ({expected: ['A','C'], observed: ['A','C'], outcome: 'pass'}),
  classify: async s => ({status: s.run?.revision === s.requirement && s.run?.outcome === 'pass' ? 'current' : 'stale'})
};

test('history binds actor, issue, installation, requirement and exact run across edits and retries', async () => {
  const store = installation();
  const log = ledger(store, '1');
  assert.equal((await log.latest()).run, null);
  const check = request(0, 'run', { candidate: 'original-v1' });
  await change(log, check, 'developer', services);
  const accept = request(1, 'accept', { runId: check.request });
  await Promise.all([change(log, accept, 'reviewer', services), change(log, accept, 'reviewer', services)]);
  await change(log, request(2, 'accept', { runId: check.request }), 'reviewer', services);
  await change(log, request(2, 'edit', { choice: 'newest' }), 'editor', services);
  await change(log, accept, 'reviewer', services);
  const reopened = await ledger(store, '1').latest();
  assert.equal(reopened.seq, 3);
  assert.equal(reopened.lastAcceptance, 2);
  const { acceptance } = await log.get(2);
  assert.equal(acceptance.actor, 'reviewer');
  assert.equal(acceptance.revision, 'original');
  assert.equal(acceptance.run.id, check.request);
  assert.equal((await ledger(store, '2').latest()).seq, 0);
  assert.equal((await ledger(installation(), '1').latest()).seq, 0);
});

test('missing, failed, stale, unauthorized and superseded evidence cannot create an acceptance', async () => {
  const log = ledger(installation(), '1');
  await assert.rejects(change(log, request(0,'accept'), 'user', services));
  const run = request(0,'run',{candidate:'original-v1'});
  await change(log, run, 'user', services);
  for (const status of ['stale','failed']) {
    await assert.rejects(change(log, request(1,'accept',{runId:run.request}), 'user',
      {...services, classify: async () => ({ status })}));
  }
  await assert.rejects(change(log, request(1,'accept',{runId:run.request}), 'viewer',
    {...services, authorize: async () => { throw new Error('Denied'); }}));
  await change(log, request(1,'run',{candidate:'ordered-v2'}), 'user', services);
  await assert.rejects(change(log, request(2,'accept',{runId:run.request}), 'user', services));
  assert.equal((await log.latest()).lastAcceptance, 0);
});

test('an edit committed during classification wins the conditional write', async () => {
  const log = ledger(installation(), '1');
  const run = request(0,'run',{candidate:'original-v1'});
  await change(log, run, 'user', services);
  const racing = {...services, classify: async () => {
    await change(log, request(1,'edit',{choice:'newest'}), 'editor', services);
    return {status:'current'};
  }};
  await assert.rejects(change(log, request(1,'accept',{runId:run.request}), 'reviewer', racing), /changed/);
  assert.equal((await log.latest()).lastAcceptance, 0);
});
