import {acceptance, alreadyRecorded} from './rules.mjs';

export const initial = { seq: 0, requirement: 'original', run: null, lastAcceptance: 0 };
const choices = ['original', 'newest'];
const candidates = ['original-v1', 'ordered-v2'];

// Each accepted mutation claims the next numbered slot exactly once. A failed
// or interrupted append leaves no second pointer to repair. Reads use KVS get.
export function ledger(store, issue) {
  const key = seq => 'review-ledger:' + issue + ':' + seq;
  const get = seq => store.get(key(seq));
  async function latest() {
    let low = 0;
    let high = 1;
    while (await get(high)) { low = high; high *= 2; }
    while (high - low > 1) {
      const mid = Math.floor((high + low) / 2);
      if (await get(mid)) low = mid;
      else high = mid;
    }
    return low ? get(low) : initial;
  }
  async function append(base, next) {
    const seq = base.seq + 1;
    try {
      await store.set(key(seq), { ...next, seq }, {keyPolicy: 'FAIL_IF_EXISTS'});
    } catch (error) {
      const winner = await get(seq);
      if (!winner) throw error;
      if (winner.request !== next.request || winner.actor !== next.actor || winner.operation !== next.operation) {
        throw new Error('Review changed. Refresh and review the current evidence.');
      }
    }
  }
  return { latest, append, get, key };
}

export async function change(log, input, actor, services) {
  const { seq, request, action } = input;
  if (!Number.isSafeInteger(seq) || seq < 0 || !/^[0-9a-f-]{36}$/.test(request) ||
      !['edit','run','accept'].includes(action)) throw new Error('Invalid review request.');
  if ((action === 'edit' && !choices.includes(input.choice)) ||
      (action === 'run' && !candidates.includes(input.candidate))) throw new Error('Invalid ordering choice.');
  const operation = JSON.stringify([action, input.choice ?? null, input.candidate ?? null, input.runId ?? null]);
  await services.authorize(action);
  const base = await log.latest();
  if (base.seq !== seq) {
    const first = await log.get(seq + 1);
    if (first?.actor === actor && first.request === request && first.operation === operation) return;
    throw new Error('Review changed. Refresh and review the current evidence.');
  }
  const next = { ...base, actor, operation, request, acceptance: null };
  if (action === 'edit') {
    next.requirement = input.choice;
  } else if (action === 'run') {
    const evidence = await services.run(base.requirement, input.candidate);
    next.run = { ...evidence, id: request, revision: base.requirement, candidate: input.candidate,
      check: 'open-task-order-v1', at: services.now() };
  } else {
    const selected = base.run?.id;
    const facts = {authorized:true, selected, reviewed:input.runId,
      eligible:!!base.run && (await services.classify(base)).status === 'current'};
    acceptance(facts);
    const duplicate = await alreadyRecorded(log, base.lastAcceptance, selected, actor, prior => prior.run.id);
    if (acceptance({...facts, alreadyRecorded:duplicate}) === 'already-recorded') return;
    next.acceptance = { actor, revision: base.requirement, run: base.run,
      at: services.now(), previous: base.lastAcceptance };
    next.lastAcceptance = seq + 1;
  }
  await services.authorize(action);
  await log.append(base, next);
}
