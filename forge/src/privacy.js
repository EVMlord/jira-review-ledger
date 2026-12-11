import {getAppContext, privacy} from '@forge/api';
import {kvs, MetadataField, WhereConditions} from '@forge/kvs';
import {stepPrivacy} from './privacy-cycle.mjs';

const entity = kvs.entity('github-review-record');
const metadata = {metadataFields:[MetadataField.CREATED_AT]};
const list = (prefix, options) => kvs.query(options).where('key',WhereConditions.beginsWith(prefix));
const io = {
  get:key => kvs.get(key),
  set:(key,value) => kvs.set(key,value),
  remove:key => kvs.delete(key),
  list:prefix => list(prefix).limit(90).getMany(),
  async page(useEntity,position) {
    if (useEntity) {
      const query = entity.query(metadata).index('by-key');
      if (position) query.where(WhereConditions.greaterThan(position));
      const {results} = await query.limit(30).getMany();
      return {results,nextCursor:results.length === 30 ? results.at(-1).key : null};
    }
    return orderingPage(position);
  },
  replace:(useEntity,key,value) => (useEntity ? entity : kvs).set(key,value),
  report:accounts => privacy.reportPersonalData(accounts)
};

// Ordering slots are review-ledger:<numeric Jira issue ID>:<numeric sequence>.
// Resume by prefix, since Forge KVS pagination tokens are short lived.
async function orderingPage(position) {
  const remaining = position ? [...position] : ['review-ledger:'];
  const prefix = remaining.pop();
  const page = await list(prefix,metadata).limit(30).getMany();
  let results = page.results;
  if (page.nextCursor) {
    const suffix = prefix.slice('review-ledger:'.length);
    const alphabet = suffix && !suffix.includes(':') ? '0123456789:' : '0123456789';
    for (const digit of alphabet) remaining.push(prefix+digit);
    const exact = suffix.includes(':') ? await kvs.get(prefix,metadata) : null;
    results = exact ? [exact] : [];
  }
  return {results,nextCursor:remaining.length ? remaining : null};
}

export async function run() {
  const state = await kvs.get('privacy:checkpoint');
  if (state?.nextAt > Date.now()) return;
  // The lease outlives Forge's hard invocation timeout. Overlapping triggers skip it.
  try { await kvs.set('privacy:lease',true,{keyPolicy:'FAIL_IF_EXISTS',ttl:{unit:'SECONDS',value:270}}); }
  catch (error) {
    if (await kvs.get('privacy:lease')) return;
    throw new Error('Privacy worker could not acquire its lease');
  }
  const deadline = Date.now()+150000;
  try {
    if (getAppContext().environmentType === 'DEVELOPMENT' && !await kvs.get('privacy:development-probe')) {
      // Atlassian reserves these identities for live Privacy API regression tests.
      const active = '5be24ad8b1653240376955d2';
      const closed = '5be24ba3f91c106033269289';
      const updates = await privacy.reportPersonalData([active,closed].map(accountId =>
        ({accountId,updatedAt:new Date().toISOString()})));
      if (!updates.some(item => item.accountId === closed && item.status === 'closed') ||
          updates.some(item => item.accountId === active && item.status === 'closed')) {
        throw new Error('Unexpected privacy probe result');
      }
      await kvs.set('privacy:development-probe',true);
      console.info('Privacy API development probe passed');
    }
    while (Date.now()<deadline && await stepPrivacy(io)) { /* checkpointed one page */ }
  } catch (error) {
    // Surface the operation and HTTP status without printing provider payloads.
    const phase = (await kvs.get('privacy:checkpoint'))?.phase ?? 'startup';
    const status = Number(error.status ?? error.responseDetails?.status) || 'unavailable';
    throw new Error(`Privacy job interrupted during ${phase} (HTTP ${status}); retrying from checkpoint`);
  } finally {
    await kvs.delete('privacy:lease');
  }
}
