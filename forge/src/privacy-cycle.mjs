import {createHash} from 'node:crypto';
import {migrateRecord} from './privacy-record.mjs';

const checkpoint = 'privacy:checkpoint';
const pending = 'privacy:pending:';
const closed = 'privacy:closed:';
const day = 86400000;
const phases = ['inventory-kvs','inventory-entity','report','erase-kvs','erase-entity','finish'];
const digest = id => createHash('sha256').update(id).digest('hex');
const iso = time => new Date(time).toISOString();

function actors(record, createdAt) {
  const found = new Map();
  if (record.actor) found.set(record.actor, iso(createdAt));
  const accepted = record.acceptance;
  if (accepted?.actor) {
    const time = iso(accepted.at ?? createdAt);
    if (!found.has(accepted.actor) || time < found.get(accepted.actor)) found.set(accepted.actor,time);
  }
  found.delete('unknown');
  return found;
}

// Each ledger key is an immutable sequence slot for application writers.
// Only this leased worker edits an existing slot, and only its identity fields.
export async function stepPrivacy(io, now = Date.now()) {
  const state = await io.get(checkpoint) ?? {phase:phases[0], startedAt:now};
  if (state.nextAt > now) return false;
  const {phase} = state;
  let cursor;
  if (phase === 'report') {
    // Drain from the first page so deleting acknowledged entries cannot skip a page.
    const {results} = await io.list(pending);
    if (results.length) {
      const accounts = results.map(row => row.value);
      let updates;
      try { updates = await io.report(accounts); }
      catch (error) {
        if (error.status !== 429) throw error;
        const retry = error.headers?.get('retry-after');
        const until = retry && !Number.isNaN(Number(retry)) ? now + Number(retry)*1000 : Date.parse(retry);
        await io.set(checkpoint,{...state,nextAt:Math.max(now+300000,until || 0)});
        return false;
      }
      for (const update of updates) {
        if (!accounts.some(account => account.accountId === update.accountId) ||
            !['closed','updated'].includes(update.status)) throw new Error('Unexpected privacy report response');
        // No mutable Atlassian profile fields are cached for updated accounts.
        if (update.status === 'closed') await io.set(closed+digest(update.accountId),true);
      }
      for (const {key} of results) await io.remove(key);
      console.info('Privacy report acknowledged', {accounts:accounts.length, updates:updates.length});
      return true;
    }
  } else if (phase === 'finish') {
    const {results} = await io.list(closed);
    for (const {key} of results) await io.remove(key);
    if (!results.length) {
      const nextAt = Math.max(now,state.startedAt+6*day);
      await io.set(checkpoint,{phase:phases[0],startedAt:nextAt,nextAt,completedAt:now});
      console.info('Privacy cycle completed', {completedAt:iso(now)});
      return false;
    }
    return true;
  } else {
    const entity = phase.endsWith('-entity');
    const inventory = phase.startsWith('inventory-');
    const page = await io.page(entity,state.cursor);
    for (const row of page.results) {
      const record = entity ? row.value.record : row.value;
      const erase = new Set();
      for (const [id,updatedAt] of actors(record,row.createdAt)) {
        if (inventory) {
          const key = pending+digest(id);
          const prior = await io.get(key);
          if (!prior || updatedAt < prior.updatedAt) await io.set(key,{accountId:id,updatedAt});
        } else if (await io.get(closed+digest(id))) erase.add(id);
      }
      const next = migrateRecord(record,erase);
      if (JSON.stringify(next) !== JSON.stringify(record)) {
        await io.replace(entity,row.key,entity ? {...row.value,record:next} : next);
      }
    }
    cursor = page.nextCursor;
  }
  const nextPhase = phases[phases.indexOf(phase)+1];
  // Allow the eventually consistent inventory index to settle before reporting.
  const settle = !cursor && (nextPhase === 'report' || nextPhase === 'erase-kvs');
  await io.set(checkpoint,cursor ? {...state,cursor} : {
    phase:nextPhase,startedAt:state.startedAt,nextAt:settle ? now+60000 : now
  });
  if (settle) return false;
  return true;
}
