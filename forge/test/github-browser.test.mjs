import test from 'node:test';
import assert from 'node:assert/strict';
import {beginBrowser,finishBrowser,browserKey,browserClient,browseGitHub,disconnectBrowser,observedJobs,verifyBrowserCommit} from '../src/github-browser.mjs';

const sha='a'.repeat(40);
function fixture() {
  const secrets=new Map(),claims=new Map(),calls=[];
  let time=100000;
  const repo={id:3,full_name:'team/app',permissions:{admin:true},default_branch:'main',private:true};
  const routes=new Map([
    ['/user',{id:7}],
    ['/user/installations?per_page=100&page=1',{installations:[{id:2,app_id:1,account:{login:'team'}},{id:9,app_id:88,account:{login:'unrelated'}}]}],
    ['/user/installations/2/repositories?per_page=100&page=1',{repositories:[repo]}],
    ['/repos/team/app/branches/main',{name:'main',commit:{sha}}],
    ['/repos/team/app/branches?per_page=100&page=1',[{name:'main',commit:{sha}}]],
    ['/repos/team/app/actions/workflows?per_page=100&page=1',{workflows:[{id:4,name:'CI',state:'active',path:'.github/workflows/ci.yml'}]}],
    ['/repos/team/app/actions/workflows/4',{id:4}],
    ['/repos/team/app/commits?sha=main&per_page=100&page=1',[{sha,commit:{message:'Change ordering\nPrivate body',author:{email:'private@example.test'}}}]],
    ['/repos/team/app/commits/'+sha,{sha}],
    ['/repos/team/app/compare/'+sha+'...main?per_page=1',{status:'ahead'}],
    ['/repos/team/app/git/matching-refs/tags/main',[]],
    ['/repos/team/app/actions/runs/10',{id:10,workflow_id:4,repository:{id:3},head_branch:'main',run_attempt:2}],
    ['/repos/team/app/actions/runs/10/attempts/2/jobs?per_page=100&page=1',{jobs:[{name:'matrix (linux)'},{name:'matrix (windows)'}]}]
  ]);
  const grant={access_token:'fixture-token',expires_in:3600,refresh_token:'never-store-this'};
  const deps={scope:{project:'P',actor:'alice'},publisher:{GITHUB_APP_ID:'1',GITHUB_APP_CLIENT_ID:'client'},now:()=>time,
    store:{getSecret:async k=>secrets.get(k),setSecret:async(k,v,options)=>secrets.set(k,{...v,_options:options}),deleteSecret:async k=>secrets.delete(k),
      set:async(k,v)=>{assert.ok(!claims.has(k),'one poll per generation');claims.set(k,v);}},
    fetcher:async(url,options)=>{
      calls.push({url,options});
      if(url.endsWith('/login/device/code')) return {ok:true,json:async()=>({device_code:'device-private',user_code:'TEST',expires_in:900,interval:5})};
      if(url.endsWith('/login/oauth/access_token')) return {ok:true,json:async()=>grant};
      assert.equal(options.headers.Authorization,'Bearer fixture-token');
      const path=url.slice('https://api.github.com'.length);
      assert.ok(routes.has(path),'unexpected request '+path);
      const data=routes.get(path);
      return data?.errorStatus ? {ok:false,status:data.errorStatus} : {ok:true,json:async()=>data};
    }};
  async function login() {const pending=await beginBrowser(deps);time+=6000;assert.deepEqual(await finishBrowser(deps,pending.handle),{connected:true});}
  async function discover() {await login();await browseGitHub(deps,{kind:'installations'});await browseGitHub(deps,{kind:'repositories',installationId:2});}
  return {deps,secrets,claims,routes,repo,grant,calls,login,discover,advance:n=>{time+=n;}};
}

test('device grant is actor/project scoped, expires, and never stores a refresh token or profile',async()=>{
  const f=fixture();
  const pending=await beginBrowser(f.deps);
  f.advance(6000);
  await assert.rejects(finishBrowser({...f.deps,scope:{project:'P',actor:'bob'}},pending.handle),/Connect your own/);
  await assert.rejects(finishBrowser({...f.deps,scope:{project:'Q',actor:'alice'}},pending.handle),/Connect your own/);
  assert.deepEqual(await finishBrowser(f.deps,pending.handle),{connected:true});
  const saved=f.secrets.get(browserKey(f.deps.scope));
  assert.equal(saved.expires-f.deps.now(),3600000);
  assert.ok(!JSON.stringify([...f.secrets.values()]).includes('never-store-this'));
  assert.equal(saved.user,undefined);
  await assert.rejects(browserClient({...f.deps,scope:{project:'P',actor:'bob'}}),/Connect your own/);
  f.advance(3600000);
  await assert.rejects(browserClient(f.deps),/Connect your own/);
  assert.equal(f.secrets.size,0);
});

test('long-lived provider grants are capped at eight hours and disconnect removes the session',async()=>{
  const f=fixture(); f.grant.expires_in=999999;
  await f.login();
  assert.equal(f.secrets.get(browserKey(f.deps.scope)).expires-f.deps.now(),8*3600000-6000);
  await disconnectBrowser(f.deps);
  await assert.rejects(browserClient(f.deps),/Connect your own/);
});

test('disconnect invalidates an in-flight sign-in and a newer grant supersedes an older one',async()=>{
  const f=fixture();
  const first=await beginBrowser(f.deps);f.advance(6000);
  await beginBrowser(f.deps);
  await assert.rejects(finishBrowser(f.deps,first.handle),/Connect your own/);
  const current=await beginBrowser(f.deps);f.advance(6000);
  const original=f.deps.fetcher;
  f.deps.fetcher=async(url,options)=>{
    const response=await original(url,options);
    if(url.endsWith('/login/oauth/access_token'))await disconnectBrowser(f.deps);
    return response;
  };
  await assert.rejects(finishBrowser(f.deps,current.handle),/Connect your own/);
  await assert.rejects(browserClient(f.deps),/Connect your own/);
});

test('discovery only lists this app installations and paginates without silently truncating',async()=>{
  const f=fixture();await f.login();
  assert.deepEqual((await browseGitHub(f.deps,{kind:'installations'})).items.map(i=>i.id),[2]);
  await assert.rejects(browseGitHub(f.deps,{kind:'repositories',installationId:9}),/accessible GitHub installation/);
  f.routes.set('/user/installations/2/repositories?per_page=100&page=1',{repositories:Array.from({length:100},(_,i)=>({...f.repo,id:i+100,full_name:'team/repo'+i}))});
  f.routes.set('/user/installations/2/repositories?per_page=100&page=2',{repositories:[f.repo]});
  assert.equal((await browseGitHub(f.deps,{kind:'repositories',installationId:2})).nextPage,2);
  const page=await browseGitHub(f.deps,{kind:'repositories',installationId:2,page:2});
  assert.equal(page.nextPage,null);assert.equal(page.items[0].repo,'team/app');
});

test('repository revocation blocks cached metadata, and token revocation deletes the session',async()=>{
  const f=fixture();await f.discover();
  f.routes.set('/user/installations/2/repositories?per_page=100&page=1',{repositories:[]});
  await assert.rejects(browseGitHub(f.deps,{kind:'branches',repoId:3}),/access changed/);
  f.routes.set('/user/installations/2/repositories?per_page=100&page=1',{errorStatus:401});
  await assert.rejects(browseGitHub(f.deps,{kind:'branches',repoId:3}),/HTTP 401/);
  assert.equal(f.secrets.size,0);
});

test('pickers return branch/workflow/commit facts without author profiles or commit message bodies',async()=>{
  const f=fixture();await f.discover();
  assert.equal((await browseGitHub(f.deps,{kind:'branches',repoId:3})).items[0].name,'main');
  assert.equal((await browseGitHub(f.deps,{kind:'workflows',repoId:3})).items[0].workflow,'ci.yml');
  assert.deepEqual((await browseGitHub(f.deps,{kind:'commits',repoId:3,branch:'main'})).items,[{sha,subject:'Change ordering'}]);
  assert.deepEqual((await observedJobs(f.deps,{repoId:3,workflowId:4,runId:10,branch:'main'})).items,[{name:'matrix (linux)'},{name:'matrix (windows)'}]);
  await assert.rejects(observedJobs(f.deps,{repoId:3,workflowId:5,runId:10,branch:'main'}),/does not match/);
});

test('full SHA-1 and SHA-256 are preserved; foreign history, ambiguous tags and malformed identifiers are rejected',async()=>{
  const f=fixture();await f.discover();const cfg={repo:'team/app',repoId:3,branch:'main'};
  assert.equal(await verifyBrowserCommit(f.deps,cfg,sha),sha);
  const long='b'.repeat(64);
  f.routes.set('/repos/team/app/commits/'+long,{sha:long});
  f.routes.set('/repos/team/app/compare/'+long+'...main?per_page=1',{status:'identical'});
  assert.equal(await verifyBrowserCommit(f.deps,cfg,long),long);
  for(const bad of ['',sha.slice(0,7),'c'.repeat(41),'c'.repeat(63),'c'.repeat(65),'z'.repeat(40),'A'.repeat(40)])
    await assert.rejects(verifyBrowserCommit(f.deps,cfg,bad),/full commit SHA/);
  f.routes.set('/repos/team/app/compare/'+sha+'...main?per_page=1',{status:'diverged'});
  await assert.rejects(verifyBrowserCommit(f.deps,cfg,sha),/trusted branch/);
  f.routes.set('/repos/team/app/git/matching-refs/tags/main',[{ref:'refs/tags/main'}]);
  await assert.rejects(verifyBrowserCommit(f.deps,cfg,long),/trusted branch/);
});
