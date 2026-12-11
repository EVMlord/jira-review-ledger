import {createHash} from 'node:crypto';

export function verifiedConfig(config) {
  if (!config || !Object.hasOwn(config, 'githubAdminId')) return config;
  const {githubAdminId, ...rest} = config;
  if (Number.isSafeInteger(githubAdminId) && githubAdminId > 0) rest.connectionVerified = true;
  return rest;
}

// Keep the same property order as the snapshot created in policyReview.
export function acceptanceIdentity({commit, revision, criterion, config, policy, rows}) {
  return createHash('sha256').update(JSON.stringify({
    commit, revision, criterion, config: verifiedConfig(config), policy, rows
  })).digest('hex');
}

export function migrateRecord(record, closed = new Set()) {
  const next = {...record};
  if (closed.has(next.actor)) delete next.actor;
  if (next.config) next.config = verifiedConfig(next.config);
  if (next.repositories) next.repositories = next.repositories.map(verifiedConfig);
  if (next.acceptance) {
    const acceptance = {...next.acceptance};
    if (closed.has(acceptance.actor)) delete acceptance.actor;
    if (acceptance.config && Object.hasOwn(acceptance.config, 'githubAdminId')) {
      acceptance.config = verifiedConfig(acceptance.config);
      if (acceptance.identity && acceptance.rows) acceptance.identity = acceptanceIdentity(acceptance);
    }
    next.acceptance = acceptance;
  }
  return next;
}
