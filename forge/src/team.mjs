import { randomUUID } from 'node:crypto';
import { beginLink, finishLink, publisherCredentials } from './link.mjs';
import { reviewContext, decide, canImport, referenceMatches, acceptance as eligibility, alreadyRecorded } from './rules.mjs';
import { ledger } from './ledger.mjs';
import { connect, runNumber, settings, verifyRun } from './github.mjs';
import { configureChecks, policyReview } from './policy.mjs';
import { verifiedConfig } from './privacy-record.mjs';
import {beginBrowser,finishBrowser,disconnectBrowser,browseGitHub,observedJobs,browserConfiguration,verifyBrowserCommit} from './github-browser.mjs';

const changed = 'Review changed. Refresh and review the current evidence.';
const ensure = (condition, message) => { if (!condition) throw new Error(message); };
const stamp = () => new Date().toISOString();
const insert = {keyPolicy:'FAIL_IF_EXISTS'};

export async function teamReview({ store, records, project, issue, actor, authorize, capabilities, native, fetcher, publisher = process.env, now = Date.now }, p) {
  const projectLog = ledger(records, 'github-project-' + project);
  const log = ledger(records, 'github-issue-' + project + '-' + issue);
  const [projectState, state] = await Promise.all([projectLog.latest(), log.latest()]);
  const repositories = (projectState.repositories ?? (projectState.config ? [projectState.config] : [])).map(verifiedConfig);
  const legacyRepoId = projectState.legacyRepoId ?? projectState.config?.repoId;
  const repoId = decide('repository', {selected:state.repoId, historical:Boolean(state.seq),
    legacy:legacyRepoId, ids:repositories.map(c => c.repoId)}) ?? undefined;
  const cfg = repositories.find(c => c.repoId === repoId);
  const repositoryOptions = repositories.map(({repoId,repo}) => ({repoId,repo}));
  const {policy, revision} = reviewContext(cfg, state.criterion);
  const secretKey = id => 'gh-secret:' + project + ':' + id;
  const bindingKey = ref => 'gh-run:' + project + ':' + issue + ':' + ref;
  const evidence = state.evidence;
  const provider = async (write, workflow = cfg) => {
    ensure(cfg.connectionVerified === true && cfg.appId === publisher.GITHUB_APP_ID, 'A project administrator must verify the GitHub connection.');
    return connect(fetcher, {...cfg,...workflow}, publisherCredentials(publisher, cfg.installation), write);
  };
  const classify = () => native('/classify', decide('classificationInput', {revision,
    referenceRevision:state.referenceRevision, reference:state.reference, evidence}));
  const append = (updates, operation) => log.append(state, {...state,acceptance:null,repoId, ...updates, actor, request:randomUUID(), operation});
  const browserDeps = {store,fetcher,publisher,now,scope:{actor,project}};
  // The resolver has already checked issue access. Browsing uses this human's
  // own GitHub token; it never uses the publisher's installation-wide catalog.
  if (p.action === 'beginBrowser') return beginBrowser(browserDeps);
  if (p.action === 'finishBrowser') return finishBrowser(browserDeps,p.handle);
  if (p.action === 'disconnectBrowser') { await disconnectBrowser(browserDeps); return {disconnected:true}; }
  if (p.action === 'browseGitHub') return browseGitHub(browserDeps,p);
  if (p.action === 'observedJobs') return observedJobs(browserDeps,p);
  if (p.action === 'browserState') {
    const access = await capabilities();
    return decide('browserState',{...p,workflow:p.workflowSelected===true,configure:access.canConfigure});
  }

  if (p.action === 'history') {
    let cursor = p.cursor;
    ensure(Number.isSafeInteger(cursor) && cursor >= 0, 'Invalid history cursor.');
    const records = [];
    while (cursor && records.length < 10) {
      const row = await log.get(cursor);
      ensure(row?.acceptance && row.lastAcceptance === cursor, 'Invalid history cursor.');
      records.push(row.acceptance);
      cursor = row.acceptance.previous;
    }
    return {records,cursor};
  }
  if (p.action === 'view' && !cfg?.checks) {
    const [access,decision] = await Promise.all([capabilities(),revision ? classify() : null]);
    return {repositories:repositoryOptions,config:cfg ?? null, seq:state.seq, criterion:state.criterion ?? '', reference:state.reference ?? null,
      evidence:evidence ?? null, history:state.lastAcceptance, revision, policy, ...access,
      runId:state.reference ? await store.get(bindingKey(state.reference)) ?? null : null,
      decision};
  }
  if (p.action !== 'view') {
    await authorize(['beginLink','finishLink','checks','saveBrowser'].includes(p.action) ? 'configure' : p.action === 'accept' ? 'accept' : 'edit');
    ensure(p.seq === state.seq && (p.configId ?? null) === (cfg?.id ?? null), changed);
  }
  if (p.action === 'selectRepository') {
    ensure(!state.criterion && repositoryOptions.some(c=>c.repoId === p.repoId),'Select an available repository before saving a criterion.');
    return append({repoId:p.repoId},p.action);
  }
  async function saveConfig(config) {
    const updated = repositories.filter(c=>c.repoId !== config.repoId).map(c=>
      c.projectPolicy === config.projectPolicy ? c : {...c,projectPolicy:config.projectPolicy,id:randomUUID()});
    updated.push(config);
    await authorize('configure');
    await projectLog.append(projectState,{repositories:updated,legacyRepoId:legacyRepoId ?? config.repoId,actor,operation:'configure',request:config.id});
  }
  if (p.action === 'saveBrowser') {
    const config = await browserConfiguration(browserDeps,p);
    await saveConfig({...config,id:randomUUID()});
    return {saved:true};
  }
  if (p.action === 'beginLink' || p.action === 'finishLink') {
    const scope = {actor, project, configId:projectState.seq};
    const deps = {store, fetcher, publisher, now, scope};
    if (p.action === 'beginLink') return beginLink(deps, settings(p), p.installation);
    const result = await finishLink(deps, p.handle);
    if (!result.config) return result;
    await authorize('configure');
    const config = {...result.config, id:randomUUID()};
    const previous = repositories.find(c=>c.repoId === config.repoId);
    if (previous?.checks) config.checks = previous.checks;
    await saveConfig(config);
    if (previous && !previous.connectionVerified) await store.deleteSecret(secretKey(previous.id));
    return {saved:true};
  }
  ensure(cfg, 'Connect a repository first.');
  if (p.action === 'selectCommit') {
    await verifyBrowserCommit(browserDeps,cfg,p.sha);
    await authorize('edit');
  }
  if (p.action === 'checks') {
    const config = await configureChecks(cfg,p,provider);
    return saveConfig({...config,id:randomUUID()});
  }
  if (p.action === 'criterion') {
    ensure(typeof p.text === 'string' && p.text.trim() && p.text.length <= 2000, 'Enter a criterion of 1 to 2000 characters.');
    if (p.text.trim() !== state.criterion) await append({criterion:p.text.trim()}, 'criterion');
    return;
  }
  if (cfg.checks) return policyReview({cfg,repositoryOptions,log,records,store,project,issue,state,actor,policy,revision,provider,
    projectLog,projectState,append,authorize,capabilities,native,bindingKey},p);
  ensure(revision, 'Save a criterion first.');
  if (p.action === 'reference' || p.action === 'dispatch') {
    ensure(p.action !== 'dispatch' || cfg.dispatch, 'This connection permits read-only access.');
    const reference = 'rl-' + (state.seq + 1) + '-' + randomUUID();
    await append({reference, referenceRevision:revision, referenceConfig:cfg.id, referenceCriterion:state.criterion},p.action);
    if (p.action === 'dispatch') {
      // Claim the reference before the external call. A retry of the same view
      // cannot dispatch twice. A lost reply can be recovered by importing the URL.
      const client = await provider(true);
      const id = await client.dispatch(reference);
      await store.set(bindingKey(reference),id,insert);
    }
    return;
  }
  if (p.action === 'import') {
    const id = runNumber(p.link,cfg.repo);
    const client = await provider(false);
    const meta = await client.get('/actions/runs/' + id);
    const ref = /^Review Ledger (rl-([1-9]\d{0,14})-[a-f0-9-]{36}) refs\/heads\//.exec(meta.display_title);
    ensure(ref, 'This run has no Review Ledger reference.');
    const issued = await log.get(Number(ref[2]));
    ensure(referenceMatches(issued, ref[1], cfg.id), 'Reference belongs to a different configuration or issue.');
    const found = await verifyRun(client.get,cfg,ref[1],id,meta);
    const binding = bindingKey(ref[1]);
    if (await store.get(binding) !== id) {
      try { await store.set(binding,id,insert); }
      catch { ensure(await store.get(binding) === id, 'Reference already belongs to another run.'); }
    }
    const next = {...found, revision:issued.referenceRevision, criterion:issued.referenceCriterion, issued:Number(ref[2])};
    if (evidence) {
      ensure(canImport(evidence, next), 'A newer observation is already selected.');
      if (JSON.stringify(next) === JSON.stringify(evidence)) return;
    }
    await authorize('edit');
    await append({evidence:next},'import');
    return;
  }
  ensure(p.action === 'accept', 'Unknown team review action.');
  const facts = {authorized:true, workflow:'legacy', selected:evidence && [evidence.id,evidence.attempt],
    reviewed:[p.runId,p.attempt], eligible:evidence?.outcome === 'pass'};
  eligibility(facts);
  const [decision,current] = await Promise.all([classify(),
    provider(false).then(client => verifyRun(client.get,cfg,evidence.reference,evidence.id))]);
  const reviewed = {...facts, eligible:decision.status === 'current', observations:[{recorded:evidence,fresh:current}]};
  eligibility(reviewed);
  const identity = a => [a.evidence.id, a.evidence.attempt, a.revision, a.config.id];
  const duplicate = await alreadyRecorded(log, state.lastAcceptance, identity({evidence,revision,config:cfg}), actor, identity);
  if (eligibility({...reviewed, alreadyRecorded:duplicate}) === 'already-recorded') {
    await authorize('accept');
    return;
  }
  const acceptance = {actor,at:stamp(),revision,criterion:state.criterion,config:cfg,policy,evidence,previous:state.lastAcceptance};
  // The next project slot must still be empty when the issue decision is written.
  const next = state.seq + 1;
  await authorize('accept');
  await records.accept(projectLog.key(projectState.seq+1), log.key(next), {...state,actor,seq:next,lastAcceptance:next,acceptance});
}
