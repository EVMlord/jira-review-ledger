import {decide, canImport, referenceMatches, acceptance as eligibility, alreadyRecorded} from './rules.mjs';
import {createHash, randomUUID} from 'node:crypto';
import {ledger} from './ledger.mjs';
import {runNumber, settings, verifyJobs} from './github.mjs';
import {acceptanceIdentity} from './privacy-record.mjs';

const requireValue = (ok,message) => { if (!ok) throw new Error(message); };
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const keyOf = c => JSON.stringify([c.workflowId,c.job]);
const shaPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

export async function configureChecks(cfg,p,provider) {
  requireValue(Array.isArray(p.checks) && p.checks.length <= 32,'Select at most 32 checks.');
  requireValue(['All','Any'].includes(p.projectPolicy) && ['inherit','All','Any'].includes(p.override),'Invalid policy.');
  const checks = [];
  const workflows = new Map();
  for (const check of p.checks) {
    const {workflow,job} = settings({...cfg,workflow:check.workflow,job:check.job});
    if (!workflows.has(workflow)) {
      const client = await provider(false,{workflow,workflowId:undefined});
      workflows.set(workflow,client.workflowId);
    }
    const item = {workflow,job,workflowId:workflows.get(workflow)};
    requireValue(!checks.some(c=>keyOf(c)===keyOf(item)),'Duplicate workflow and job.');
    checks.push(item);
  }
  checks.sort((a,b)=>a.workflowId-b.workflowId || (a.job < b.job ? -1 : 1));
  return {...cfg,projectPolicy:p.projectPolicy,override:p.override,checks};
}

export async function policyReview(ctx,p) {
  const {cfg,log,state,append,provider,policy,revision,store,bindingKey} = ctx;
  const checks = cfg.checks;
  const legacy = state.evidence;
  const legacyKey = legacy && keyOf({workflowId:cfg.workflowId,job:legacy.job});
  const latest = state.latestChecks ?? (legacy ? {[legacyKey]:legacy} : {});
  const viewCommit = p.action === 'view' || p.action === 'accept' ? p.viewCommit : null;
  if (viewCommit != null) requireValue(typeof viewCommit === 'string' && shaPattern.test(viewCommit),'Enter a full commit SHA.');
  const commit = viewCommit ?? state.commit ?? null;
  const commitLog = sha => ledger(ctx.records,'github-commit-'+ctx.project+'-'+ctx.issue+'-'+cfg.repoId+'-'+sha);
  async function rowsForReview() {
    const selected = commit ? (await commitLog(commit).latest()).observations ?? {} : {};
    return checks.map(check=>{
      const key = keyOf(check);
      const candidates = {selected:selected[key], latest:latest[key], legacy:key === legacyKey ? legacy : null};
      const meta = e => e && {sha:e.sha, issued:e.issued};
      const {source, waiting} = decide('selection', {selected:meta(candidates.selected), legacy:meta(candidates.legacy),
        latest:meta(candidates.latest), pending:state.workflowRefs?.[check.workflowId], revision, commit});
      const e = candidates[source] ?? null;
      const observation = {revision:e?.revision ?? '-',sha:e?.sha ?? '-',outcome:waiting ? 'missing' : e?.outcome ?? 'missing'};
      return {...check,evidence:e,observation};
    });
  }
  async function evaluate() {
    const rows = await rowsForReview();
    const result = await ctx.native('/policy',{policy,revision:revision ?? '-',commit:commit ?? '-',observations:rows.map(r=>r.observation)});
    requireValue(typeof result.eligible === 'boolean' && result.states?.length===rows.length,'Invalid policy result.');
    return {eligible:result.eligible,rows:rows.map((r,i)=>({...r,status:result.states[i]}))};
  }
  if (p.action==='view') {
    const [access,review] = await Promise.all([ctx.capabilities(),evaluate()]);
    return {...access,...review,config:cfg,repositories:ctx.repositoryOptions,policy,commit,revision,
      seq:state.seq,history:state.lastAcceptance,criterion:state.criterion ?? '',reference:state.reference ?? null,
      runId:state.reference ? await store.get(bindingKey(state.reference)) ?? null : null};
  }
  if (p.action==='selectCommit') {
    requireValue(typeof p.sha==='string' && shaPattern.test(p.sha),'Enter a full commit SHA.');
    return append({commit:p.sha},p.action);
  }
  requireValue(revision,'Save a criterion first.');
  if (p.action==='reference' || p.action==='dispatch') {
    const workflow = checks.find(c=>c.workflowId===p.workflowId);
    requireValue(workflow,'Select a designated workflow.');
    requireValue(p.action!=='dispatch' || cfg.dispatch,'This connection permits read-only access.');
    const seq = state.seq+1;
    const reference = 'rl-'+seq+'-'+randomUUID();
    await append({reference,referenceRevision:revision,referenceCriterion:state.criterion,referenceConfig:cfg.id,
      referenceWorkflow:workflow.workflowId,workflowRefs:{...state.workflowRefs,[workflow.workflowId]:{seq,revision}}},p.action);
    if (p.action==='dispatch') {
      const client=await provider(true,workflow);
      const id=await client.dispatch(reference);
      await store.set(bindingKey(reference),id,{keyPolicy:'FAIL_IF_EXISTS'});
    }
    return;
  }
  async function fetchGroup(workflow,reference,id,client,meta) {
    const group=checks.filter(c=>c.workflowId===workflow.workflowId);
    client ??= await provider(false,workflow);
    return verifyJobs(client.get,{...cfg,...workflow},reference,id,group.map(c=>c.job),meta);
  }
  if (p.action==='import') {
    const id=runNumber(p.link,cfg.repo);
    requireValue(checks.length,'Designate a check before importing.');
    const client=await provider(false,checks[0]);
    const meta=await client.get('/actions/runs/'+id);
    const ref=/^Review Ledger (rl-([1-9]\d{0,14})-[a-f0-9-]{36}) refs\/heads\//.exec(meta.display_title);
    const issued=ref && await log.get(Number(ref[2]));
    const workflow=checks.find(c=>c.workflowId===meta.workflow_id);
    requireValue(workflow && referenceMatches(issued,ref?.[1],cfg.id,workflow.workflowId),'Run does not match the issued workflow reference.');
    const found=await fetchGroup(workflow,issued.reference,id,client,meta);
    const runKey=bindingKey(issued.reference);
    if (await store.get(runKey)!==id) {
      try { await store.set(runKey,id,{keyPolicy:'FAIL_IF_EXISTS'}); }
      catch {requireValue(await store.get(runKey)===id,'Reference already belongs to another run.');}
    }
    const bucket=commitLog(meta.head_sha);
    const base=await bucket.latest();
    const observations={...base.observations};
    const latestChecks={...latest};
    let changed=false;
    for (const obs of found) {
      const key=keyOf({...workflow,job:obs.job});
      const next={...obs,revision:issued.referenceRevision,criterion:issued.referenceCriterion,issued:issued.seq};
      const prev=observations[key];
      requireValue(canImport(prev,next),'A newer observation is already selected.');
      if (hash(next)!==hash(prev ?? null)) changed=true;
      observations[key]=next;
      if (!latestChecks[key] || next.issued>=latestChecks[key].issued) latestChecks[key]=next;
    }
    if (!changed) return;
    await ctx.authorize('edit');
    await ctx.records.importCommit(log.key(state.seq+1),{...state,acceptance:null,actor:ctx.actor,repoId:cfg.repoId,seq:state.seq+1,latestChecks},
      bucket.key(base.seq+1),{seq:base.seq+1,observations});
    return;
  }
  requireValue(p.action==='accept','Select the reviewed commit.');
  const review=await evaluate();
  const facts = {authorized:true, workflow:'multi', selected:commit, reviewed:p.commit, eligible:review.eligible};
  eligibility(facts);
  const grouped=new Map();
  for (const row of review.rows.filter(row=>row.evidence)) {
    const id=row.evidence.id;
    if (!grouped.has(id)) grouped.set(id,[]);
    grouped.get(id).push(row);
  }
  const groups=Array.from(grouped.values());
  const client=await provider(false,checks[0]);
  async function revalidateGroup(rows) {
    const sample=rows[0];
    const found=await verifyJobs(client.get,{...cfg,...sample},sample.evidence.reference,sample.evidence.id,rows.map(r=>r.job));
    return rows.map((row,i)=>({recorded:row.evidence, fresh:found[i]}));
  }
  for (let i=0;i<groups.length;i+=4) {
    const batches = await Promise.all(groups.slice(i,i+4).map(revalidateGroup));
    for (const observations of batches) eligibility({...facts, observations});
  }
  const snapshot={commit,revision,criterion:state.criterion,config:cfg,policy,rows:review.rows};
  const identity=acceptanceIdentity(snapshot);
  const duplicate = await alreadyRecorded(log, state.lastAcceptance, identity, ctx.actor,
    prior => prior.rows ? acceptanceIdentity(prior) : prior.identity);
  if (eligibility({...facts, alreadyRecorded:duplicate}) === 'already-recorded') {
    await ctx.authorize('accept');
    return;
  }
  const acceptance={...snapshot,actor:ctx.actor,identity,at:new Date().toISOString(),previous:state.lastAcceptance};
  const seq=state.seq+1;
  await ctx.authorize('accept');
  await ctx.records.accept(ctx.projectLog.key(ctx.projectState.seq+1),log.key(seq),{...state,actor:ctx.actor,seq,lastAcceptance:seq,acceptance});
}
