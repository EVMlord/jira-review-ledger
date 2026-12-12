import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { teamReview } from '../src/team.mjs';
import {readReview} from '../src/agent-review.mjs';
import { runNumber, verifyRun } from '../src/github.mjs';

const key = generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'}).toString();
const config = {repo:'team/app',workflow:'ci.yml',job:'verify',branch:'main',dispatch:true,
  projectPolicy:'All',override:'inherit',appId:'1',installation:'2',key};
const sha = 'a'.repeat(40);
const link = 'https://github.com/team/app/actions/runs/42';

test('SHA-256 commits preserve identity through selection, import and acceptance', async () => {
  const {invoke, run, job, deps} = fixture();
  const commit = 'c'.repeat(64);
  run.head_sha = job.head_sha = commit;
  await invoke('configure', config);
  await invoke('checks', {checks:[{workflow:'ci.yml',job:'verify'}],override:'inherit',projectPolicy:'All'});
  await invoke('criterion', {text:'Open support tickets are newest first.'});
  await invoke('selectCommit', {sha:commit});
  await invoke('dispatch', {workflowId:4});
  await invoke('import', {link});
  await invoke('accept', {commit});
  assert.equal((await invoke('view')).commit, commit);
  const history = await invoke('history', {cursor:(await invoke('view')).history});
  assert.equal(history.records.length, 1);
  assert.equal(history.records[0].commit, commit);
  assert.equal(history.records[0].rows[0].evidence.sha, commit);
  const agent = await readReview({issueKey:'KAN-5',workflow:'github',commit}, {
    ...deps, getIssue:async key => ({key,id:deps.issue,fields:{project:{id:deps.project}}})
  });
  assert.equal(agent.eligible, true);
  assert.equal(agent.checks[0].evidence.sha, commit);
  for (const invalid of ['c'.repeat(39), 'c'.repeat(41), 'c'.repeat(63), 'c'.repeat(65), 'z'.repeat(64)]) {
    await assert.rejects(invoke('selectCommit', {sha:invalid}), /full commit SHA/);
  }
  run.head_sha = 'd'.repeat(64);
  await assert.rejects(invoke('import', {link}));
});
function fixture() {
  const rows = new Map();
  const set = async (k,v) => { if (rows.has(k)) throw new Error('conflict'); rows.set(k,v); };
  const records = {get:async k=>rows.get(k),set,async importCommit(issue,a,commit,b) {
    if (rows.has(issue) || rows.has(commit)) throw new Error('conflict');
    rows.set(issue,a); rows.set(commit,b);
  },async accept(project,issue,v) {
    if (rows.has(project)) throw new Error('configuration changed');
    await set(issue,v);
  }};
  const store = {...records,setSecret:async (k,v)=>rows.set(k,v),getSecret:records.get,deleteSecret:async k=>rows.delete(k)};
  const run = {id:42,repository:{id:3},head_repository:{id:3},workflow_id:4,event:'workflow_dispatch',
    head_branch:'main',path:'.github/workflows/ci.yml',head_sha:sha,run_attempt:1,status:'completed',conclusion:'success'};
  const job = {id:5,run_id:42,head_sha:sha,name:'verify',status:'completed',conclusion:'success'};
  const jobs=[job];
  const secondRun={...run,id:43,workflow_id:8,path:'.github/workflows/test.yml'};
  const secondJob={...job,id:9,run_id:43};
  const get = async path => {
    if (!path) return {full_name:'team/app',id:3};
    if (path === '/actions/workflows/ci.yml') return {id:4,path:run.path};
    if (path === '/actions/runs/42') return run;
    if (path === '/actions/workflows/test.yml') return {id:8,path:secondRun.path};
    if (path === '/actions/runs/'+secondRun.id) return secondRun;
    if (path.startsWith('/actions/runs/'+secondRun.id+'/') && path.includes('/jobs?')) return {jobs:[secondJob],total_count:1};
    if (path.startsWith('/git/matching-refs/')) return [];
    if (path.startsWith('/compare/')) return {status:'identical'};
    if (path.includes('/jobs?')) return {jobs,total_count:jobs.length};
    throw new Error('Unexpected request: '+path);
  };
  const grants = [];
  let time = Date.now();
  const advance = () => { time += 6000; };
  const deps = {store,records,now:()=>time,publisher:{GITHUB_APP_ID:'1',GITHUB_APP_CLIENT_ID:'test',GITHUB_APP_PRIVATE_KEY_B64:Buffer.from(key).toString('base64')},project:'10',issue:'100',actor:'human',authorize:async()=>{},
    capabilities:async()=>({canEdit:true,canConfigure:true,canAccept:true}),
    native:async (path,p)=>{
      if (path==='/policy') {
        const states=p.observations.map(o=>o.outcome==='missing'?'missing':o.revision!==p.revision || o.sha!==p.commit?'stale':o.outcome==='pass'?'current':'failed');
        return {states,eligible:states.length>0 && (p.policy==='All'?states.every(s=>s==='current'):states.includes('current'))};
      }
      return {status:p.outcome === 'missing' ? 'missing' : p.currentRevision !== p.checkedRevision ? 'stale' :
        p.outcome === 'pass' ? 'current' : 'failed'};
    },
    async fetcher(url, options) {
      const path=url.slice('https://api.github.com'.length);
      let data;
      if (url.endsWith('/login/device/code')) data={user_code:'TEST',device_code:'private',expires_in:900};
      else if (url.endsWith('/login/oauth/access_token')) data={access_token:'user'};
      else if (path === '/user') data={id:7};
      else if (path === '/user/installations?per_page=100&page=1') data={installations:[{id:2,app_id:1,account:{login:'team'}}]};
      else if (path === '/user/installations/2/repositories?per_page=100&page=1') data={repositories:[{id:3,full_name:'team/app',permissions:{admin:true},default_branch:'main'}]};
      else if (path.startsWith('/repos/team/app/commits/')) data={sha:path.split('/').at(-1)};
      else if (path === '/repos/team/app/branches/main') data={name:'main'};
      else if (path === '/repos/team/app' && options.headers.Authorization === 'Bearer user') data={id:3,full_name:'team/app',permissions:{admin:true}};
      else if (path === '/repos/team/app/installation') data={id:2};
      else if (path === '/app/installations/2/access_tokens') {
        grants.push(JSON.parse(options.body)); data={token:'fixture'};
      } else if (path.endsWith('/dispatches')) {
        const {ref,inputs}=JSON.parse(options.body);
        const selected=path.includes('/8/')?secondRun:run;
        selected.display_title='Review Ledger '+inputs.review_reference+' refs/heads/'+ref;
        data={workflow_run_id:selected.id};
      } else {
        assert.ok(path.startsWith('/repos/team/app'));
        data=await get(path.slice('/repos/team/app'.length));
      }
      return {ok:true,json:async()=>data};
    }};
  const invoke = async (action, data={}) => {
    if (action === 'configure') {
      const result = await invoke('beginLink',data);
      advance();
      const saved=await invoke('finishLink',{handle:result.handle});
      const browsing=await invoke('beginBrowser');advance();
      await invoke('finishBrowser',{handle:browsing.handle});
      await invoke('browseGitHub',{kind:'installations'});
      await invoke('browseGitHub',{kind:'repositories',installationId:2});
      return saved;
    }
    const view=await teamReview(deps,{action:'view'});
    return teamReview(deps,{action,seq:view.seq,configId:view.config?.id??null,...data});
  };
  return {invoke,deps,run,job,jobs,secondRun,secondJob,get,grants,advance};
}

test('browser configuration discovers installation and requires both administrators',async()=>{
  const {invoke,deps,advance}=fixture();
  const grant=await invoke('beginBrowser');advance();await invoke('finishBrowser',{handle:grant.handle});
  await invoke('browseGitHub',{kind:'installations'});
  await invoke('browseGitHub',{kind:'repositories',installationId:2});
  const input={repoId:3,branch:'main',checks:[{workflow:'ci.yml',job:'verify'}],projectPolicy:'All',override:'inherit',dispatch:false};
  await invoke('saveBrowser',input);
  const view=await invoke('view');
  assert.equal(view.config.installation,'2');
  assert.equal(view.config.checks[0].job,'verify');
  const original=deps.fetcher;
  deps.fetcher=async(url,options)=>url.includes('/user/installations/2/repositories')?
    {ok:true,json:async()=>({repositories:[{id:3,full_name:'team/app',permissions:{admin:false}}]})}:original(url,options);
  await assert.rejects(invoke('saveBrowser',input),/repository administrator/);
  assert.equal((await invoke('view')).config.id,view.config.id);
  deps.fetcher=original;
  deps.authorize=async()=>{throw Error('Jira permission denied');};
  await assert.rejects(invoke('saveBrowser',input),/Jira permission denied/);
});

test('disconnected browsing and permission loss cannot persist a commit selection',async()=>{
  const {invoke,deps}=fixture();await invoke('configure',config);
  await invoke('checks',{checks:[{workflow:'ci.yml',job:'verify'}],projectPolicy:'All',override:'inherit'});
  await invoke('criterion',{text:'Trusted branch only'});
  let calls=0;
  deps.authorize=async()=>{if(++calls===2)throw Error('Permission lost');};
  await assert.rejects(invoke('selectCommit',{sha}),/Permission lost/);
  assert.equal((await invoke('view')).commit,null);
  deps.authorize=async()=>{};
  await invoke('disconnectBrowser');
  await assert.rejects(invoke('selectCommit',{sha}),/Connect your own GitHub/);
  assert.equal((await invoke('view')).commit,null);
});

test('one workflow imports mixed jobs atomically and history preserves the Any decision',async()=>{
  const {invoke,job,jobs,deps}=fixture();
  await invoke('configure',config);
  const checks=[{workflow:'ci.yml',job:'verify'},{workflow:'ci.yml',job:'test'}];
  const savePolicy=override=>invoke('checks',{checks,override,projectPolicy:'All'});
  await savePolicy('inherit');
  await invoke('criterion',{text:'Release candidate passes designated checks.'});
  await invoke('selectCommit',{sha});
  await invoke('dispatch',{workflowId:4});
  jobs.push({...job,id:6,name:'test',conclusion:'failure'});
  await invoke('import',{link});
  const all=await invoke('view');
  async function checkAgent(panel) {
    const getIssue = async key => ({key,id:deps.issue,fields:{project:{id:deps.project}}});
    const agent = await readReview({issueKey:'KAN-5',workflow:'github',commit:sha},{...deps,getIssue});
    assert.equal(agent.eligible,panel.eligible);
    assert.equal(agent.revision,panel.revision);
    assert.equal(agent.policy,panel.policy);
    assert.deepEqual(agent.checks.map(r=>[r.status,r.evidence?.url]),panel.rows.map(r=>[r.status,r.evidence?.url]));
    assert.equal((await invoke('view')).seq,panel.seq);
    assert.equal('config' in agent,false);
  }
  await checkAgent(all);
  assert.deepEqual(all.rows.map(r=>r.status),['failed','current']);
  assert.equal(all.eligible,false);
  await assert.rejects(invoke('accept',{commit:sha}));
  await invoke('import',{link});
  assert.equal((await invoke('view')).seq,all.seq);
  await savePolicy('Any');
  const any=await invoke('view');
  await checkAgent(any);
  assert.equal(any.eligible,true);
  await invoke('accept',{commit:sha});
  await invoke('accept',{commit:sha});
  const before=await invoke('view');
  await savePolicy('All');
  await assert.rejects(teamReview(deps,{action:'accept',commit:sha,seq:before.seq,configId:any.config.id}),/changed/);
  const history=await invoke('history',{cursor:before.history});
  assert.equal(history.records.length,1);
  assert.equal(history.records[0].policy,'Any');
  assert.deepEqual(history.records[0].rows.map(r=>r.status),['failed','current']);
  await invoke('checks',{checks:[],projectPolicy:'Any',override:'inherit'});
  assert.equal((await invoke('view')).eligible,false);
});

test('repositories share a project default, select independently and preserve existing issues',async()=>{
  const {invoke,deps,jobs,job,run}=fixture();
  const checks=[{workflow:'ci.yml',job:'verify'},{workflow:'ci.yml',job:'test'}];
  jobs.push({...job,id:6,name:'test',conclusion:'failure'});
  await invoke('configure',config);
  await invoke('checks',{checks,projectPolicy:'All',override:'inherit'});
  await invoke('criterion',{text:'Existing issue'});
  await invoke('selectCommit',{sha});
  await invoke('dispatch',{workflowId:4});
  await invoke('import',{link});
  const original=deps.fetcher;
  deps.fetcher=async(url,options)=>{
    const root='https://api.github.com/repos/team/second';
    if(url==='https://api.github.com/user/installations/2/repositories?per_page=100&page=1') return {ok:true,json:async()=>({repositories:[
      {id:3,full_name:'team/app',permissions:{admin:true}}, {id:10,full_name:'team/second',permissions:{admin:true}}
    ]})};
    const data=url===root ? {id:10,full_name:'team/second',permissions:{admin:true}} :
      url===root+'/installation' ? {id:2} : url===root+'/actions/workflows/ci.yml' ? {id:20,path:'.github/workflows/ci.yml'} : null;
    if (data) return {ok:true,json:async()=>data};
    if (url===root+'/actions/runs/42') return {ok:true,json:async()=>({...run,workflow_id:20,repository:{id:10},head_repository:{id:10}})};
    return original(url.replace(root,'https://api.github.com/repos/team/app'),options);
  };
  await invoke('configure',{...config,repo:'team/second',override:'Any'});
  const first=await invoke('view');
  assert.equal(first.config.repoId,3);
  assert.equal(first.policy,'All');
  assert.equal(first.eligible,false);
  assert.equal(first.repositories.length,2);
  deps.issue='new';
  assert.equal((await invoke('view')).config,null);
  await assert.rejects(invoke('criterion',{text:'Before selection'}));
  await invoke('selectRepository',{repoId:10});
  assert.equal((await invoke('view')).policy,'Any');
  await invoke('checks',{checks,projectPolicy:'All',override:'Any'});
  await invoke('criterion',{text:'Second issue'});
  await invoke('selectCommit',{sha});
  await invoke('dispatch',{workflowId:20});
  await invoke('import',{link:link.replace('team/app','team/second')});
  assert.equal((await invoke('view')).eligible,true);
  await invoke('accept',{commit:sha});
  await invoke('checks',{checks:[],projectPolicy:'Any',override:'All'});
  assert.equal((await invoke('view')).policy,'All');
  deps.issue='100';
  assert.equal((await invoke('view')).policy,'Any');
  await assert.rejects(invoke('selectRepository',{repoId:10}));
});

test('separate workflows count only observations of the selected commit',async()=>{
  const {invoke,secondRun,secondJob}=fixture();
  await invoke('configure',config);
  await invoke('checks',{checks:[{workflow:'ci.yml',job:'verify'},{workflow:'test.yml',job:'verify'}],
    projectPolicy:'All',override:'inherit'});
  await invoke('criterion',{text:'Both workflows pass'});
  await invoke('selectCommit',{sha});
  await invoke('dispatch',{workflowId:4});
  await invoke('import',{link});
  assert.deepEqual((await invoke('view')).rows.map(r=>r.status),['current','missing']);
  await invoke('dispatch',{workflowId:8});
  const other='b'.repeat(40);
  secondRun.head_sha=secondJob.head_sha=other;
  const otherLink=link.replace('42','43');
  await invoke('import',{link:otherLink});
  assert.deepEqual((await invoke('view')).rows.map(r=>r.status),['current','stale']);
  await invoke('selectCommit',{sha:other});
  assert.deepEqual((await invoke('view')).rows.map(r=>r.status),['stale','current']);
  await invoke('selectCommit',{sha});
  secondRun.id=secondJob.run_id=44;
  secondJob.id=10;
  await invoke('dispatch',{workflowId:8});
  secondRun.head_sha=secondJob.head_sha=sha;
  await invoke('import',{link:link.replace('42','44')});
  assert.deepEqual((await invoke('view')).rows.map(r=>r.status),['current','current']);
  await invoke('accept',{commit:sha});
  secondRun.run_attempt++;
  await assert.rejects(invoke('accept',{commit:sha}),/changed/);
});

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

test('device approval binds actor and project, enforces poll interval and cannot be replayed',async()=>{
  const {invoke,deps,advance}=fixture();
  const link=await invoke('beginLink',config);
  assert.deepEqual(Object.keys(link).sort(),['handle','userCode']);
  assert.deepEqual(await invoke('finishLink',link),{retryAfter:5});
  advance();
  deps.actor='other';
  await assert.rejects(invoke('finishLink',link));
  deps.actor='human'; deps.project='20';
  await assert.rejects(invoke('finishLink',link));
  deps.project='10';
  const attempts = await Promise.allSettled([invoke('finishLink',link),invoke('finishLink',link)]);
  assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
  await assert.rejects(invoke('finishLink',link));
});
test('refuses expired or denied authorization, nonadmins and substituted installations',async()=>{
  for (const fail of ['expired','denied','nonadmin','installation']) {
    const {invoke,deps,advance}=fixture();
    const link=await invoke('beginLink',{...config,installation:fail==='installation'?'42':'2'});
    advance();
    if (fail==='expired') deps.now=()=>Date.now()+1000000;
    const fetch=deps.fetcher;
    deps.fetcher=async (url,options)=>{
      if(fail==='denied' && url.endsWith('/oauth/access_token')) return {ok:true,json:async()=>({error:'access_denied'})};
      if(fail==='nonadmin' && url.endsWith('/repos/team/app')) return {ok:true,json:async()=>({full_name:'team/app',id:3,permissions:{admin:false}})};
      return fetch(url,options);
    };
    await assert.rejects(invoke('finishLink',link));
    assert.equal((await invoke('view')).config,null);
  }
});

test('pending sign-in backs off and keeps the original repository settings',async()=>{
  const {invoke,deps,advance}=fixture();
  const link=await invoke('beginLink',config);
  const original=deps.fetcher;
  let polls=0;
  deps.fetcher=async (url,options)=>{
    if (url.endsWith('/oauth/access_token') && ++polls <= 2)
      return {ok:true,json:async()=>({error:polls===1?'authorization_pending':'slow_down'})};
    return original(url,options);
  };
  advance();
  assert.equal((await invoke('finishLink',link)).retryAfter,5);
  advance();
  assert.equal((await invoke('finishLink',link)).retryAfter,10);
  advance();
  assert.equal((await invoke('finishLink',link)).retryAfter,4);
  advance();
  await invoke('finishLink',{...link,repo:'other/repo',installation:'3'});
  const saved=(await invoke('view')).config;
  assert.equal(saved.repo,config.repo);
  assert.equal(saved.installation,config.installation);
});
