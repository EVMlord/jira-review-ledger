import {createHash} from 'node:crypto';
import {executeModule} from '@evmlord/kelft-forge-binding/worker';
import image from './rules-image.mjs';

let module;
export function decide(type, data) {
  module ??= new WebAssembly.Module(Buffer.from(image, 'base64'));
  return executeModule(module, {schemaVersion:'0.2', state:{}, event:{type, data}}).state;
}

export function presentHistory(page, workflow) {
  const records = page.records.map(record => ({...record, actor:record.actor ?? 'Former reviewer'}));
  return {...page, records, lines:records.map(record => decide('historyLine', {record,workflow}))};
}

export function reviewContext(cfg, criterion) {
  if (!cfg) return {revision:null, policy:undefined};
  const {repoId, branch, workflowId, job, checks, projectPolicy, override} = cfg;
  const decision = decide('context', {criterion, config:{repoId, branch, workflowId, job, checks, projectPolicy, override}});
  const revision = decision.revisionParts
    ? createHash('sha256').update(JSON.stringify(decision.revisionParts)).digest('hex') : null;
  return {policy:decision.policy, revision};
}

export function canImport(previous, next) {
  const identity = obs => obs && {id:obs.id, attempt:obs.attempt, issued:obs.issued};
  return decide('supersedes', {previous:identity(previous), next:identity(next)});
}

export function referenceMatches(issued, reference, configId, workflowId) {
  const record = issued && {reference:issued.reference, referenceConfig:issued.referenceConfig, referenceWorkflow:issued.referenceWorkflow};
  return decide('binding', {issued:record, reference, configId, workflowId});
}

export function acceptance(facts) {
  const decision = decide('acceptance', facts);
  if (decision.disposition === 'rejected') throw new Error(decision.reason);
  return decision.disposition;
}

export async function alreadyRecorded(log, cursor, selected, actor, identity) {
  while (cursor) {
    const {acceptance:prior} = await log.get(cursor);
    const action = decide('history', {selected, actor, previous:identity(prior), previousActor:prior.actor ?? ''});
    if (action === 'stop') break;
    if (action === 'already-recorded') return true;
    cursor = prior.previous;
  }
  return false;
}
