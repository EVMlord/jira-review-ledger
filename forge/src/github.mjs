import { createSign } from 'node:crypto';

const apiVersion = '2026-03-10';
const segment = encodeURIComponent;
const numberId = value => Number.isSafeInteger(value) && value > 0;
const requireValue = (ok, message) => { if (!ok) throw new Error(message); };

export function settings(input) {
  const { repo, workflow, job, branch, projectPolicy, override, dispatch } = input;
  requireValue(typeof repo === 'string' && /^[\w.-]+\/[\w.-]+$/.test(repo) &&
    repo.split('/').every(part => !['.', '..'].includes(part)) && repo.length <= 160, 'Enter owner/repository.');
  requireValue(typeof workflow === 'string' && /^[\w.-]+\.ya?ml$/.test(workflow), 'Enter a workflow filename.');
  requireValue(typeof job === 'string' && job.trim() && job.length <= 128, 'Enter the exact job name.');
  requireValue(typeof branch === 'string' && /^[\w./-]{1,200}$/.test(branch) && !branch.includes('..'), 'Enter a trusted branch.');
  requireValue(['All','Any'].includes(projectPolicy) && ['inherit','All','Any'].includes(override) &&
    typeof dispatch === 'boolean', 'Invalid check policy.');
  return { repo: repo.toLowerCase(), workflow, job, branch, projectPolicy, override, dispatch };
}

export function runNumber(link, repo) {
  const match = typeof link === 'string' && /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/actions\/runs\/(\d+)\/?$/.exec(link);
  requireValue(match && match[1].toLowerCase() === repo && numberId(Number(match[2])), 'Paste the run URL from the configured repository.');
  return Number(match[2]);
}

export async function request(fetcher, token, path, body) {
  const response = await fetcher('https://api.github.com' + path, {
    method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json', 'X-GitHub-Api-Version': apiVersion, 'User-Agent': 'Review-Ledger' },
    ...(body === undefined ? {} : {body: JSON.stringify(body)})
  });
  if (!response.ok) throw new Error('GitHub request failed (HTTP ' + response.status + '). Verify repository access and retry.');
  return response.json();
}

export async function connect(fetcher, config, secret, write = false) {
  requireValue(!write || config.dispatch, 'This connection permits read-only access.');
  const now = Math.floor(Date.now() / 1000);
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const claims = encode({alg:'RS256',typ:'JWT'}) + '.' + encode({iat:now-60,exp:now+480,iss:secret.appId});
  const jwt = claims + '.' + createSign('RSA-SHA256').update(claims).sign(secret.key, 'base64url');
  const installation = await request(fetcher, jwt, '/repos/' + config.repo + '/installation');
  requireValue(String(installation.id) === secret.installation, 'This installation does not cover the repository.');
  const grant = await request(fetcher, jwt, '/app/installations/' + segment(secret.installation) + '/access_tokens', {
    repositories: [config.repo.split('/')[1]], permissions: { actions: write ? 'write' : 'read', contents:'read' }
  });
  const root = '/repos/' + config.repo;
  const get = path => request(fetcher, grant.token, root + path);
  const [repository,workflow] = await Promise.all([get(''),get('/actions/workflows/' + segment(config.workflow))]);
  requireValue(repository.full_name.toLowerCase() === config.repo && numberId(repository.id) &&
    numberId(workflow.id) && workflow.path === '.github/workflows/' + config.workflow, 'Repository or workflow mismatch.');
  if (config.repoId) requireValue(repository.id === config.repoId && (!config.workflowId || workflow.id === config.workflowId), 'Connection identity changed.');
  return { get, repoId:repository.id, workflowId:workflow.id, async dispatch(reference) {
    requireValue(write && config.dispatch, 'This connection permits read-only access.');
    const data = await request(fetcher, grant.token, root + '/actions/workflows/' + workflow.id + '/dispatches',
      {ref:config.branch, inputs:{review_reference:reference}});
    requireValue(numberId(data.workflow_run_id), 'GitHub did not return a run ID. Locate the run by its reference.');
    return data.workflow_run_id;
  }};
}

export async function verifyRun(get, config, reference, id, metadata) {
  const [evidence] = await verifyJobs(get, config, reference, id, [config.job], metadata, false);
  return evidence;
}

export async function verifyJobs(get, config, reference, id, names, metadata, allowMissing = true) {
  requireValue(numberId(id), 'Invalid workflow run.');
  const path = '/actions/runs/' + id;
  const r = metadata ?? await get(path);
  requireValue(r.id === id && r.repository?.id === config.repoId && r.head_repository?.id === config.repoId &&
    r.workflow_id === config.workflowId && r.event === 'workflow_dispatch' && r.head_branch === config.branch &&
    r.path === '.github/workflows/' + config.workflow && r.display_title === 'Review Ledger ' + reference + ' refs/heads/' + config.branch &&
    /^[a-f0-9]{40}$/.test(r.head_sha) && numberId(r.run_attempt), 'Run does not match the designated repository, workflow, ref or review reference.');
  const [tags,lineage] = await Promise.all([
    get('/git/matching-refs/tags/' + config.branch.split('/').map(segment).join('/')),
    get('/compare/' + r.head_sha + '...' + segment(config.branch) + '?per_page=1')
  ]);
  requireValue(Array.isArray(tags) && !tags.some(tag => tag.ref === 'refs/tags/' + config.branch), 'Ambiguous branch and tag name.');
  requireValue(['identical','ahead'].includes(lineage.status), 'The run commit is outside the trusted branch history.');
  const matches = [];
  for (let page = 1; ; page++) {
    const data = await get(path + '/attempts/' + r.run_attempt + '/jobs?per_page=100&page=' + page);
    requireValue(Array.isArray(data.jobs) && Number.isSafeInteger(data.total_count) && data.total_count <= 1000, 'Unsupported job inventory.');
    matches.push(...data.jobs.filter(job => names.includes(job.name)));
    if (page * 100 >= data.total_count) break;
  }
  if (!allowMissing && !matches.length && r.status !== 'completed') throw new Error('The designated job has not started yet. Verify the run again later.');
  return names.map(name => {
    const jobs = matches.filter(job => job.name === name);
    if (!jobs.length && allowMissing) {
      return {id,attempt:r.run_attempt,sha:r.head_sha,jobId:null,job:name,repository:config.repo,reference,
        url:'https://github.com/'+config.repo+'/actions/runs/'+id+'/attempts/'+r.run_attempt,
        conclusion:'missing',workflowConclusion:r.conclusion ?? 'pending',outcome:'missing'};
    }
    requireValue(jobs.length === 1, 'Expected exactly one designated job in this attempt.');
    return observation(config, reference, r, jobs[0]);
  });
}

function observation(config, reference, r, j) {
  const id = r.id;
  requireValue(j.run_id === id && j.head_sha === r.head_sha && numberId(j.id), 'Job identity mismatch.');
  const finished = r.status === 'completed' && j.status === 'completed';
  const evaluated = finished && ['success','failure'].includes(r.conclusion);
  return { id, attempt:r.run_attempt, sha:r.head_sha, jobId:j.id, job:j.name, repository:config.repo,
    reference, url:'https://github.com/' + config.repo + '/actions/runs/' + id + '/attempts/' + r.run_attempt,
    conclusion:finished ? j.conclusion : 'pending', workflowConclusion:r.conclusion ?? 'pending',
    outcome:evaluated && j.conclusion === 'success' ? 'pass' : evaluated && j.conclusion === 'failure' ? 'fail' : 'missing' };
}
