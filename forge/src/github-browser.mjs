import {createHash, randomUUID} from 'node:crypto';
import {request,connect,settings} from './github.mjs';
import {publisherCredentials} from './link.mjs';
import {configureChecks} from './policy.mjs';

const ensure = (ok, message) => { if (!ok) throw new Error(message); };
const sessionError = 'Connect your own GitHub account to browse repositories.';
const validId = n => Number.isSafeInteger(n) && n > 0;
const fullSha = s => typeof s === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(s);
const enc = encodeURIComponent;
const maxAge = 8 * 60 * 60 * 1000;
const ttl = milliseconds => ({ttl:{unit:'SECONDS',value:Math.max(1,Math.ceil(milliseconds / 1000))}});
// KVS already isolates app installations; the digest additionally isolates actor/project.
export const browserKey = scope => 'gh-browser:' + createHash('sha256').update(JSON.stringify([scope.project,scope.actor])).digest('hex');

async function oauth(fetcher, path, body) {
  const res = await fetcher('https://github.com/login/' + path, {method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(body)});
  ensure(res.ok,'GitHub sign-in is unavailable.');
  return res.json();
}

export async function beginBrowser({store,fetcher,publisher,scope,now=Date.now}) {
  ensure(publisher.GITHUB_APP_CLIENT_ID && publisher.GITHUB_APP_ID,'The publisher must configure GitHub sign-in.');
  const grant = await oauth(fetcher,'device/code',{client_id:publisher.GITHUB_APP_CLIENT_ID});
  ensure(grant.device_code && grant.user_code && Number.isInteger(grant.expires_in) && grant.expires_in > 0,'GitHub could not start sign-in.');
  const duration = Math.min(900,grant.expires_in)*1000;
  const interval = Math.max(5,Number(grant.interval)||5);
  const handle = randomUUID();
  // A login generation is invalidated by disconnect or a newer sign-in.
  // Finishing an in-flight OAuth request never rewrites this marker.
  await store.setSecret(browserKey(scope)+':generation',{handle,expires:now()+maxAge},ttl(maxAge));
  await store.setSecret('gh-browser-device:'+handle,{scope:{project:scope.project,actor:scope.actor},clientId:publisher.GITHUB_APP_CLIENT_ID,
    appId:publisher.GITHUB_APP_ID,device:grant.device_code,expires:now()+duration,next:now()+interval*1000,interval,generation:0},ttl(duration));
  return {handle,userCode:grant.user_code};
}

export async function finishBrowser(deps,handle) {
  const {store,fetcher,publisher,scope,now=Date.now} = deps;
  ensure(typeof handle === 'string' && /^[a-f0-9-]{36}$/.test(handle),sessionError);
  const key = 'gh-browser-device:'+handle;
  const pending = await store.getSecret(key);
  const generation=await store.getSecret(browserKey(scope)+':generation');
  ensure(pending && pending.expires > now() && pending.scope.actor===scope.actor && pending.scope.project===scope.project &&
    generation?.handle===handle && generation.expires>now() && pending.clientId===publisher.GITHUB_APP_CLIENT_ID && pending.appId===publisher.GITHUB_APP_ID,sessionError);
  if (now()<pending.next) return {retryAfter:Math.ceil((pending.next-now())/1000)};
  await store.set(key+':'+pending.generation,true,{...ttl(pending.expires-now()),keyPolicy:'FAIL_IF_EXISTS'});
  const grant = await oauth(fetcher,'oauth/access_token',{client_id:pending.clientId,device_code:pending.device,
    grant_type:'urn:ietf:params:oauth:grant-type:device_code'});
  if (['authorization_pending','slow_down'].includes(grant.error)) {
    const interval=pending.interval+(grant.error==='slow_down'?5:0);
    await store.setSecret(key,{...pending,interval,next:now()+interval*1000,generation:pending.generation+1},ttl(pending.expires-now()));
    return {retryAfter:interval};
  }
  await store.deleteSecret(key);
  ensure(typeof grant.access_token==='string' && !grant.error,'GitHub sign-in was denied or expired.');
  const user=await request(fetcher,grant.access_token,'/user');
  ensure(validId(user.id),'GitHub could not verify your account.');
  const duration=Math.min(generation.expires-now(),Number.isFinite(grant.expires_in) && grant.expires_in>0 ? grant.expires_in*1000 : maxAge);
  ensure(duration>0 && (await store.getSecret(browserKey(scope)+':generation'))?.handle===handle,sessionError);
  // Deliberately retain neither refresh token nor GitHub profile/identifier.
  await store.setSecret(browserKey(scope),{token:grant.access_token,expires:now()+duration,
    clientId:pending.clientId,appId:pending.appId,nonce:handle},ttl(duration));
  return {connected:true};
}

export async function disconnectBrowser({store,scope}) {
  const key=browserKey(scope);
  const generation=await store.getSecret(key+':generation');
  await store.deleteSecret(key+':generation');
  await Promise.all([store.deleteSecret(key),store.deleteSecret(key+':catalog'),
    ...(generation?.handle?[store.deleteSecret('gh-browser-device:'+generation.handle)]:[])]);
}

export async function browserClient(deps) {
  const {store,scope,publisher,fetcher,now=Date.now}=deps;
  const key=browserKey(scope);
  const session=await store.getSecret(key);
  const generation=await store.getSecret(key+':generation');
  if (!session || generation?.handle!==session.nonce || session.expires<=now() || session.clientId!==publisher.GITHUB_APP_CLIENT_ID || session.appId!==publisher.GITHUB_APP_ID) {
    if (session) await disconnectBrowser(deps);
    throw new Error(sessionError);
  }
  const catalog=await store.getSecret(key+':catalog');
  session.installations=catalog?.nonce===session.nonce?catalog.installations:[];
  session.repositories=catalog?.nonce===session.nonce?catalog.repositories:[];
  return {session, async save() {
    const active=await store.getSecret(key);
    const activeGeneration=await store.getSecret(key+':generation');
    ensure(active?.nonce===session.nonce && activeGeneration?.handle===session.nonce && session.expires>now(),sessionError);
    // Never rewrite the token during browsing: an in-flight catalog response
    // cannot resurrect a disconnected session or replace a newer login.
    const saved={nonce:session.nonce,installations:session.installations,repositories:session.repositories};
    ensure(Buffer.byteLength(JSON.stringify(saved),'utf8')<=110000,'This browsing session is full. Reconnect and narrow GitHub App access.');
    await store.setSecret(key+':catalog',saved,ttl(session.expires-now()));
  }, async get(path) {
    try { return await request(fetcher,session.token,path); }
    catch (error) {
      // Reauthorization is needed after token expiry, revocation or loss of provider access.
      if (/HTTP (401|403)/.test(error.message)) await disconnectBrowser(deps);
      throw error;
    }
  }};
}

function pageNumber(value=1) { ensure(Number.isSafeInteger(value) && value>=1 && value<=1000,'Invalid page.'); return value; }
function list(data,field) { const rows=field?data?.[field]:data; ensure(Array.isArray(rows),'Invalid GitHub inventory.'); return rows; }
function pageResult(items,page) { return {items,nextPage:items.length===100?page+1:null}; }

export async function browseGitHub(deps,p) {
  const client=await browserClient(deps);
  const page=pageNumber(p.page);
  if (p.kind==='installations') {
    const data=await client.get('/user/installations?per_page=100&page='+page);
    const all=list(data,'installations');
    const items=all.filter(i=>String(i.app_id)===String(deps.publisher.GITHUB_APP_ID) && !i.suspended_at && validId(i.id))
      .map(i=>({id:i.id,account:String(i.account?.login??''),url:'https://github.com/settings/installations/'+i.id}));
    for (const i of items) if (!client.session.installations.includes(i.id)) client.session.installations.push(i.id);
    await client.save();
    return {items,nextPage:all.length===100?page+1:null};
  }
  if (p.kind==='repositories') {
    ensure(validId(p.installationId) && client.session.installations.includes(p.installationId),'Select an accessible GitHub installation.');
    const data=await client.get('/user/installations/'+p.installationId+'/repositories?per_page=100&page='+page);
    const all=list(data,'repositories');
    const items=all.filter(r=>validId(r.id) && typeof r.full_name==='string').map(r=>({id:r.id,repo:r.full_name,
      installationId:p.installationId,admin:r.permissions?.admin===true,defaultBranch:r.default_branch??'',private:r.private===true}));
    for (const r of items) {
      const previous=client.session.repositories.findIndex(v=>v.id===r.id);
      if (previous>=0) client.session.repositories[previous]=r; else client.session.repositories.push(r);
    }
    ensure(client.session.repositories.length<=5000,'Too many repositories for this browsing session. Narrow GitHub App access.');
    await client.save();
    return {items,nextPage:all.length===100?page+1:null};
  }
  const repo=await browserRepository(client,p.repoId);
  const root='/repos/'+repo.repo;
  if (p.kind==='branches') return pageResult(list(await client.get(root+'/branches?per_page=100&page='+page)).map(b=>({name:b.name,sha:b.commit?.sha})),page);
  if (p.kind==='workflows') {
    const all=list(await client.get(root+'/actions/workflows?per_page=100&page='+page),'workflows');
    return {items:all.filter(w=>w.state==='active' && /^\.github\/workflows\/[\w.-]+\.ya?ml$/.test(w.path))
      .map(w=>({id:w.id,name:w.name,workflow:w.path.slice('.github/workflows/'.length)})),nextPage:all.length===100?page+1:null};
  }
  ensure(typeof p.branch==='string' && p.branch.length>0 && p.branch.length<=200,'Select a branch.');
  await client.get(root+'/branches/'+enc(p.branch));
  if (p.kind==='commits') {
    const all=list(await client.get(root+'/commits?sha='+enc(p.branch)+'&per_page=100&page='+page));
    ensure(all.every(c=>fullSha(c.sha)),'GitHub returned an unsupported commit identifier.');
    return pageResult(all.map(c=>({sha:c.sha,subject:String(c.commit?.message??'').split('\n')[0].slice(0,200)})),page);
  }
  ensure(p.kind==='jobs' && validId(p.workflowId),'Select a workflow.');
  const workflow=await client.get(root+'/actions/workflows/'+p.workflowId);
  ensure(workflow.id===p.workflowId,'Workflow identity changed.');
  // Observed names only. A workflow with no runs still permits explicit job entry.
  const runs=list(await client.get(root+'/actions/workflows/'+p.workflowId+'/runs?branch='+enc(p.branch)+'&per_page=100&page='+page),'workflow_runs');
  return {items:runs.map(r=>({id:r.id,attempt:r.run_attempt,sha:r.head_sha})),nextPage:runs.length===100?page+1:null,kind:'runs'};
}

export async function browserRepository(client,id,admin=false) {
  ensure(validId(id),'Select a repository.');
  const known=client.session.repositories.find(r=>r.id===id);
  ensure(known,'Refresh the repository list and select an accessible repository.');
  // Recheck the user's current intersection with this installation, not an app-wide token.
  let found;
  for (let page=1; page<=50; page++) {
    const rows=list(await client.get('/user/installations/'+known.installationId+'/repositories?per_page=100&page='+page),'repositories');
    found=rows.find(r=>r.id===id);
    if (found || rows.length<100) break;
  }
  ensure(found && found.full_name?.toLowerCase()===known.repo.toLowerCase(),'Repository access changed. Refresh your GitHub connection.');
  ensure(!admin || found.permissions?.admin===true,'A GitHub repository administrator must save the connection.');
  return {...known,admin:found.permissions?.admin===true};
}

export async function observedJobs(deps,p) {
  const client=await browserClient(deps);
  const repo=await browserRepository(client,p.repoId);
  ensure(validId(p.runId) && validId(p.workflowId),'Select an observed run.');
  const root='/repos/'+repo.repo;
  const run=await client.get(root+'/actions/runs/'+p.runId);
  ensure(run.workflow_id===p.workflowId && run.repository?.id===repo.id && run.head_branch===p.branch,'Run does not match the selected repository, workflow and branch.');
  const page=pageNumber(p.page);
  const jobs=list(await client.get(root+'/actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100&page='+page),'jobs');
  return pageResult(jobs.map(j=>({name:j.name})),page);
}

export async function verifyBrowserCommit(deps,cfg,sha) {
  ensure(fullSha(sha),'Enter a full commit SHA.');
  const client=await browserClient(deps);
  const repo=await browserRepository(client,cfg.repoId);
  ensure(repo.repo.toLowerCase()===cfg.repo,'Repository identity changed.');
  const root='/repos/'+repo.repo;
  const [commit,lineage,tags]=await Promise.all([
    client.get(root+'/commits/'+sha),client.get(root+'/compare/'+sha+'...'+enc(cfg.branch)+'?per_page=1'),
    client.get(root+'/git/matching-refs/tags/'+cfg.branch.split('/').map(enc).join('/'))]);
  ensure(commit.sha===sha && ['identical','ahead'].includes(lineage.status) && Array.isArray(tags) &&
    !tags.some(t=>t.ref==='refs/tags/'+cfg.branch),'The selected commit is outside the unambiguous trusted branch history.');
  return sha;
}

export async function browserConfiguration(deps,p) {
  const client=await browserClient(deps);
  const repo=await browserRepository(client,p.repoId,true);
  ensure(Array.isArray(p.checks) && p.checks.length>0 && p.checks.length<=32,'Designate between 1 and 32 checks.');
  const input=settings({...p,repo:repo.repo,workflow:p.checks[0].workflow,job:p.checks[0].job});
  const branch=await client.get('/repos/'+repo.repo+'/branches/'+enc(input.branch));
  ensure(branch.name===input.branch,'Select an existing trusted branch.');
  const secret=publisherCredentials(deps.publisher,String(repo.installationId));
  const connection=await connect(deps.fetcher,input,secret,input.dispatch);
  ensure(connection.repoId===repo.id,'Repository identity changed.');
  const config={...input,repoId:repo.id,workflowId:connection.workflowId,installation:String(repo.installationId),
    appId:deps.publisher.GITHUB_APP_ID,connectionVerified:true};
  const configured=await configureChecks(config,p,(_write,workflow)=>connect(deps.fetcher,{...config,...workflow},secret,false));
  // Recheck the human's GitHub admin permission after provider requests, before the host's atomic write.
  await browserRepository(client,repo.id,true);
  return configured;
}
