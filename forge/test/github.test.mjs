import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { teamReview } from '../src/team.mjs';
import { runNumber, verifyRun } from '../src/github.mjs';

const key = generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'}).toString();
const config = {repo:'team/app',workflow:'ci.yml',job:'verify',branch:'main',dispatch:true,
  projectPolicy:'All',override:'inherit',appId:'1',installation:'2',key};
const sha = 'a'.repeat(40);
const link = 'https://github.com/team/app/actions/runs/42';
function fixture() {
  const rows = new Map();
  const set = async (k,v) => { if (rows.has(k)) throw new Error('conflict'); rows.set(k,v); };
  const records = {get:async k=>rows.get(k),set,async accept(project,issue,v) {
    if (rows.has(project)) throw new Error('configuration changed');
    await set(issue,v);
  }};
  const store = {...records,setSecret:set,getSecret:records.get,deleteSecret:async k=>rows.delete(k)};
  const run = {id:42,repository:{id:3},head_repository:{id:3},workflow_id:4,event:'workflow_dispatch',
    head_branch:'main',path:'.github/workflows/ci.yml',head_sha:sha,run_attempt:1,status:'completed',conclusion:'success'};
  const job = {id:5,run_id:42,head_sha:sha,name:'verify',status:'completed',conclusion:'success'};
  const get = async path => {
    if (!path) return {full_name:'team/app',id:3};
    if (path === '/actions/workflows/ci.yml') return {id:4,path:run.path};
    if (path === '/actions/runs/42') return run;
    if (path.startsWith('/git/matching-refs/')) return [];
    if (path.startsWith('/compare/')) return {status:'identical'};
    if (path.includes('/jobs?')) return {jobs:[job],total_count:1};
    throw new Error('Unexpected request: '+path);
  };
  const grants = [];
  const deps = {store,records,project:'10',issue:'100',actor:'human',authorize:async()=>{},
    capabilities:async()=>({canEdit:true,canConfigure:true,canAccept:true}),
    native:async (_,p)=>({status:p.outcome === 'missing' ? 'missing' : p.currentRevision !== p.checkedRevision ? 'stale' :
      p.outcome === 'pass' ? 'current' : 'failed'}),
    async fetcher(url, options) {
      const path=url.slice('https://api.github.com'.length);
      let data;
      if (path === '/app/installations/2/access_tokens') {
        grants.push(JSON.parse(options.body)); data={token:'fixture'};
      } else if (path.endsWith('/dispatches')) {
        const {ref,inputs}=JSON.parse(options.body);
        run.display_title='Review Ledger '+inputs.review_reference+' refs/heads/'+ref;
        data={workflow_run_id:run.id};
      } else {
        assert.ok(path.startsWith('/repos/team/app'));
        data=await get(path.slice('/repos/team/app'.length));
      }
      return {ok:true,json:async()=>data};
    }};
  const invoke = async (action, data={}) => {
    const view=await teamReview(deps,{action:'view'});
    return teamReview(deps,{action,seq:view.seq,configId:view.config?.id??null,...data});
  };
  return {invoke,deps,run,job,get,grants};
}

test('Jira dispatch and GitHub import share evidence, immutable acceptance and retry handling', async () => {
  const {invoke,run,grants}=fixture();
  await invoke('configure',config);
  await invoke('criterion',{text:'Exports include currency.'});
  await invoke('dispatch');
  assert.equal((await invoke('view')).runId,42);
  await invoke('import',{link});
  const before=await invoke('view');
  assert.equal(before.decision.status,'current');
  await invoke('import',{link});
  assert.equal((await invoke('view')).seq,before.seq);
  await invoke('accept',{runId:42,attempt:1});
  await invoke('accept',{runId:42,attempt:1});
  const {records}=await invoke('history',{cursor:(await invoke('view')).history});
  assert.equal(records.length,1);
  assert.deepEqual([records[0].actor,records[0].criterion,records[0].policy,records[0].evidence.sha],
    ['human','Exports include currency.','All',sha]);
  await invoke('configure',{...config,override:'Any'});
  await invoke('accept',{runId:42,attempt:1});
  const updated=await invoke('history',{cursor:(await invoke('view')).history});
  assert.deepEqual(updated.records.map(a=>a.policy),['Any','All']);
  run.run_attempt=2;
  await assert.rejects(invoke('accept',{runId:42,attempt:1}),/changed/);
  assert.ok(grants.some(g=>g.permissions.actions === 'write'));
  assert.ok(grants.every(g=>g.repositories.join() === 'app'));
});

test('manual reference binds late result, unrelated issue cannot import, failures stay visible',async()=>{
  const {invoke,run,job,deps,grants}=fixture();
  await invoke('configure',{...config,dispatch:false});
  await invoke('criterion',{text:'First criterion'});
  await assert.rejects(invoke('dispatch'),/read-only/);
  await invoke('reference');
  const v=await invoke('view');
  run.display_title='Review Ledger '+v.reference+' refs/heads/main';
  await invoke('criterion',{text:'Changed criterion'});
  await invoke('import',{link});
  assert.equal((await invoke('view')).decision.status,'stale');
  assert.equal((await invoke('view')).evidence.criterion,'First criterion');
  deps.issue='101';
  await invoke('criterion',{text:'Changed criterion'});
  await assert.rejects(invoke('import',{link}),/different configuration or issue/);
  deps.issue='100';
  job.conclusion='failure'; run.run_attempt++;
  await invoke('import',{link});
  assert.equal((await invoke('view')).evidence.outcome,'fail');
  const saved=(await invoke('view')).seq;
  deps.fetcher=async()=>({ok:false,status:503});
  await assert.rejects(invoke('import',{link}),/503/);
  assert.equal((await invoke('view')).seq,saved);
  assert.ok(grants.every(g=>g.permissions.actions === 'read'));
});

test('wrong provider identity, ambiguous jobs and refs cannot satisfy the designated check',async()=>{
  const {run,get,job}=fixture();
  const c={...config,repoId:3,workflowId:4};
  run.display_title='Review Ledger example refs/heads/main';
  for (const [field,bad] of Object.entries({repository:{id:8},head_repository:{id:9},workflow_id:8,
    head_branch:'other',display_title:'Review Ledger different refs/heads/main',event:'push',path:'.github/workflows/other.yml'})) {
    const saved=run[field]; run[field]=bad;
    await assert.rejects(verifyRun(get,c,'example',42)); run[field]=saved;
  }
  assert.throws(()=>runNumber(link.replace('team/app','other/app'),c.repo));
  await assert.rejects(verifyRun(async path=>path.includes('/jobs?')?{jobs:[job,job],total_count:2}:get(path),c,'example',42));
  job.name='other'; await assert.rejects(verifyRun(get,c,'example',42));
  job.name='verify';
  for (const conclusion of ['skipped','cancelled','action_required']) {
    job.conclusion=conclusion;
    assert.equal((await verifyRun(get,c,'example',42)).outcome,'missing');
  }
  run.conclusion='cancelled'; job.conclusion='success';
  assert.equal((await verifyRun(get,c,'example',42)).outcome,'missing');
  run.status='in_progress'; job.conclusion='success';
  assert.equal((await verifyRun(get,c,'example',42)).outcome,'missing');
});

test('permission loss or a change to the criterion or project policy during acceptance prevents storage', async () => {
  for (const race of ['permission','criterion','policy']) {
    const {invoke,deps} = fixture();
    await invoke('configure',config);
    await invoke('criterion',{text:'Exports include currency.'});
    await invoke('dispatch');
    await invoke('import',{link});
    let checks = 0;
    deps.authorize = async action => {
      if (action !== 'accept' || ++checks !== 2) return;
      if (race === 'permission') throw new Error('Permission revoked');
      if (race === 'criterion') await invoke('criterion',{text:'Export both currency and price.'});
      if (race === 'policy') await invoke('configure',{...config,override:'Any'});
    };
    await assert.rejects(invoke('accept',{runId:42,attempt:1}));
    assert.equal((await invoke('view')).history,0);
  }
});
