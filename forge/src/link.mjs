import { randomUUID } from 'node:crypto';
import { connect, request } from './github.mjs';

const ensure = (ok, message) => { if (!ok) throw new Error(message); };
const invalid = 'This sign-in expired or the project connection changed. Start a new sign-in.';
const ttl = {ttl:{unit:'MINUTES', value:15}};

export function publisherCredentials(env, installation) {
  ensure(env.GITHUB_APP_ID && env.GITHUB_APP_PRIVATE_KEY_B64, 'The publisher must configure the GitHub App signing key.');
  return {appId:env.GITHUB_APP_ID, installation, key:Buffer.from(env.GITHUB_APP_PRIVATE_KEY_B64,'base64').toString('utf8')};
}

async function oauth(fetcher, path, body) {
  const res = await fetcher('https://github.com/login/' + path,{
    method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
    headers:{Accept:'application/json','Content-Type':'application/json'}, body:JSON.stringify(body)
  });
  ensure(res.ok, 'GitHub sign-in is unavailable.');
  return res.json();
}

export async function beginLink({store,fetcher,publisher,scope,now}, config, installation) {
  ensure(typeof installation === 'string' && /^[1-9]\d{0,18}$/.test(installation),'Enter the numeric installation ID.');
  publisherCredentials(publisher,installation);
  const clientId = publisher.GITHUB_APP_CLIENT_ID;
  ensure(clientId,'The publisher must configure the GitHub App client ID.');
  const grant = await oauth(fetcher,'device/code',{client_id:clientId});
  ensure(grant.device_code && grant.user_code && Number.isInteger(grant.expires_in) && grant.expires_in > 0,
    'GitHub could not start device sign-in. Check the app device-flow setting.');
  const handle = randomUUID();
  const interval = Math.max(5, Number(grant.interval) || 5);
  await store.setSecret('gh-device:'+handle,{scope,config,installation,clientId,appId:publisher.GITHUB_APP_ID,
    device:grant.device_code, expires:now()+Math.min(900,grant.expires_in)*1000,
    next:now()+interval*1000, interval, generation:0},ttl);
  return {handle,userCode:grant.user_code};
}

export async function finishLink({store,fetcher,publisher,scope,now},handle) {
  ensure(typeof handle === 'string' && /^[0-9a-f-]{36}$/.test(handle),invalid);
  const key = 'gh-device:'+handle;
  const s = await store.getSecret(key);
  ensure(s && s.expires > now() && s.scope.project === scope.project && s.scope.actor === scope.actor &&
    s.scope.configId === scope.configId && s.clientId === publisher.GITHUB_APP_CLIENT_ID && s.appId === publisher.GITHUB_APP_ID,invalid);
  if (now() < s.next) return {retryAfter:Math.ceil((s.next-now())/1000)};
  // Installation-scoped atomic claim: only one poller may exchange this generation.
  await store.set(key+':'+s.generation,true,{...ttl,keyPolicy:'FAIL_IF_EXISTS'});
  const grant = await oauth(fetcher,'oauth/access_token',{client_id:s.clientId,device_code:s.device,
    grant_type:'urn:ietf:params:oauth:grant-type:device_code'});
  if (['authorization_pending','slow_down'].includes(grant.error)) {
    const interval = s.interval + (grant.error === 'slow_down' ? 5 : 0);
    await store.setSecret(key,{...s,interval,next:now()+interval*1000,generation:s.generation+1},ttl);
    return {retryAfter:interval};
  }
  await store.deleteSecret(key);
  ensure(grant.access_token && !grant.error,'GitHub sign-in was denied or expired.');
  const [user,repo] = await Promise.all(['/user','/repos/'+s.config.repo].map(path=>request(fetcher,grant.access_token,path)));
  ensure(Number.isSafeInteger(user.id) && user.id > 0 && repo.permissions?.admin === true &&
    repo.full_name?.toLowerCase() === s.config.repo,'Sign in with a GitHub administrator of the selected repository.');
  const client = await connect(fetcher,s.config,publisherCredentials(publisher,s.installation),s.config.dispatch);
  ensure(repo.id === client.repoId,'GitHub repository identity changed.');
  return {config:{...s.config,installation:s.installation,appId:s.appId,connectionVerified:true,
    repoId:client.repoId,workflowId:client.workflowId}};
}
