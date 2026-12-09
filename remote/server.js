import { createServer } from 'node:http';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { parseDecision, runReviewer } from './reviewer.js';

const forgeKeys = createRemoteJWKSet(new URL('https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json'));

export function buildServer(appId, review, keys = forgeKeys) {
  if (!/^ari:cloud:ecosystem::app\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(appId)) {
    throw new Error('Set REVIEW_LEDGER_APP_ID to the registered Forge app ARI');
  }
  let active = 0;
  return createServer({ headersTimeout: 5000, requestTimeout: 10000, maxHeaderSize: 16384 }, async (req, res) => {
    function reply(status, body) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    }
    if (req.url !== '/review' || req.method !== 'POST') return reply(404, { error: 'unknown_route' });
    try {
      const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '');
      if (!match) throw new Error('Missing token');
      const { payload } = await jwtVerify(match[1], keys, {
        issuer: 'forge/invocation-token', audience: appId, algorithms: ['RS256'], requiredClaims: ['exp', 'iat']
      });
      if (payload.app?.id !== appId) throw new Error('Incorrect app');
    } catch {
      return reply(401, { error: 'unauthorized' });
    }
    if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
      return reply(415, { error: 'expected_json' });
    }
    let revision;
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 256) return reply(413, { error: 'input_too_large' });
        chunks.push(chunk);
      }
      const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      revision = input.currentRevision;
      if (Object.keys(input).length !== 1 || !['rev-1', 'rev-2'].includes(revision)) throw new Error();
    } catch {
      return reply(400, { error: 'invalid_demo_input' });
    }
    if (active >= 2) return reply(503, { error: 'reviewer_busy' });
    active++;
    try {
      reply(200, parseDecision(await review(revision)));
    } catch {
      reply(502, { error: 'reviewer_unavailable' });
    } finally { active--; }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { REVIEW_LEDGER_APP_ID, KELFT_BIN, REVIEW_PROJECT } = process.env;
  if (![KELFT_BIN, REVIEW_PROJECT].every(path => path && isAbsolute(path))) {
    throw new Error('Set absolute KELFT_BIN and REVIEW_PROJECT paths');
  }
  buildServer(REVIEW_LEDGER_APP_ID, revision => runReviewer(KELFT_BIN, REVIEW_PROJECT, revision))
    .listen(8787, '127.0.0.1');
}
