import { createRemoteJWKSet, jwtVerify } from 'jose';
import { parseDecision } from './reviewer.js';

const forgeKeys = createRemoteJWKSet(new URL('https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json'));

const requirements = ['original', 'newest'];
const candidates = ['original-v1', 'ordered-v2'];

function command(path, input) {
  const count = Object.keys(input).length;
  const hashOrAbsent = (value,length) => typeof value === 'string' &&
    (value === '-' || (value.length === length && /^[a-f0-9]+$/.test(value)));
  const commitOrAbsent = value => hashOrAbsent(value,40) || hashOrAbsent(value,64);
  if (path === '/policy' && count === 4 && ['All','Any'].includes(input.policy) &&
      hashOrAbsent(input.revision,64) && commitOrAbsent(input.commit) &&
      Array.isArray(input.observations) && input.observations.length <= 32 &&
      input.observations.every(o => o && hashOrAbsent(o.revision,64) && commitOrAbsent(o.sha) &&
        ['pass','fail','missing'].includes(o.outcome))) {
    return [input.policy,input.revision,input.commit,...input.observations.flatMap(o=>[o.revision,o.sha,o.outcome])];
  }
  if (path === '/review' && count === 1 && ['rev-1', 'rev-2'].includes(input.currentRevision)) {
    return [input.currentRevision];
  }
  if (path === '/ordering' && count === 2 && requirements.includes(input.currentRevision) && candidates.includes(input.candidate)) {
    return [input.currentRevision, input.candidate];
  }
  if (path === '/classify' && count === 3) {
    const fields = [input.currentRevision, input.checkedRevision, input.outcome];
    if (fields.every(value => typeof value === 'string' && value.length > 0 && !value.includes('\0'))) return fields;
  }
  throw new Error();
}

function parseEvidence(raw) {
  const value = JSON.parse(raw);
  if (!value || Object.keys(value).length !== 3 || !['pass','fail'].includes(value.outcome) ||
      ![value.expected, value.observed].every(list => Array.isArray(list) && list.length <= 3 &&
        list.every(id => ['A','B','C'].includes(id)))) throw new Error('Invalid check evidence');
  return value;
}

function reply(status, body) {
  return Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
}

export function createReviewer(appId, review, keys = forgeKeys, ordering, policy, classifyHttp, judgeAppId) {
  const allowedApps = judgeAppId ? [appId,judgeAppId] : [appId];
  if (!allowedApps.every(id => /^ari:cloud:ecosystem::app\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))) {
    throw new Error('Set REVIEW_LEDGER_APP_ID to the registered Forge app ARI');
  }
  let active = 0;
  return async function handle({method, path, headers, body}) {
    if (!['/review', '/classify', '/ordering','/policy'].includes(path) || method !== 'POST') return reply(404, { error: 'unknown_route' });
    try {
      const match = /^Bearer ([^\s]+)$/i.exec(headers.authorization ?? '');
      if (!match) throw new Error('Missing token');
      const { payload } = await jwtVerify(match[1], keys, {
        issuer: 'forge/invocation-token', audience: allowedApps, algorithms: ['RS256'], requiredClaims: ['exp', 'iat']
      });
      const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
      if (!allowedApps.includes(payload.app?.id) || !audiences.includes(payload.app.id)) throw new Error('Incorrect app');
    } catch {
      return reply(401, { error: 'unauthorized' });
    }
    if (headers['content-type']?.split(';')[0].trim() !== 'application/json') {
      return reply(415, { error: 'expected_json' });
    }
    let args;
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of body) {
        size += chunk.length;
        if (size > (path === '/policy' ? 6144 : 256)) return reply(413, { error: 'input_too_large' });
        chunks.push(chunk);
      }
      const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      args = command(path, input);
    } catch {
      return reply(400, { error: 'invalid_demo_input' });
    }
    if (active >= 2) return reply(503, { error: 'reviewer_busy' });
    active++;
    try {
      if (path === '/classify') {
        const {code, body} = JSON.parse(await classifyHttp(...args));
        if (code === 400 && body?.error === 'invalid_demo_input') return reply(code, {error:body.error});
        if (code !== 200) throw new Error('Invalid review response');
        return reply(code, parseDecision(JSON.stringify(body)));
      }
      if (path === '/policy') {
        const result = JSON.parse(await policy(...args));
        if (typeof result.eligible !== 'boolean' || !Array.isArray(result.states) || result.states.length !== (args.length-3)/3 ||
          !result.states.every(s=>['current','stale','failed','missing'].includes(s))) throw new Error('Invalid policy result');
        return reply(200,{eligible:result.eligible,states:result.states});
      }
      const result = path === '/ordering' ? parseEvidence(await ordering(...args)) : parseDecision(await review(...args));
      return reply(200, result);
    } catch {
      return reply(502, { error: 'reviewer_unavailable' });
    } finally { active--; }
  };
}
