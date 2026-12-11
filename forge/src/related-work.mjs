import labels from './related-work-labels.mjs';

const query = `query ReviewLedger_linkedIssues($queryKey:String!, $params:CypherRequestParams, $after:String) {
  customQuery(queryKey:$queryKey, queryParams:$params, first:25, after:$after) {
    edges { node { columns { key value { ... on CypherQueryResultNode {
      data { ... on JiraWorkItem { id key summary webUrl } }
    } } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

export async function linkedWork(issue, loadContext) {
  try {
    const {cloudId, queryKey, request} = loadContext();
    if (!cloudId || !queryKey) throw new Error(cloudId ? 'Missing graph query key' : 'Missing site context');
    const prefix = 'ari:cloud:jira:' + cloudId + ':issue/';
    const source = prefix + issue.id;
    const items = new Map();
    const seen = new Set();
    let after = null;
    do {
      const response = await request(query, {queryKey, params:{id:source}, after});
      if (!response.ok) throw new Error('Graph HTTP ' + response.status);
      const {data, errors} = await response.json();
      if (errors?.length) {
        const first = errors[0];
        // Diagnostics omit parameters, result rows and user-supplied content.
        const terms = String(first.message).toLowerCase().match(/query|scope|authorized|permission|forbidden|argument|invalid|unknown|field|context|app|key|header|allowlist|operation|missing|denied|tenant|provision|rate|service|internal|error|timeout|not found|experimental|beta|authentication|failed|persisted|enabled|querykey|region|execution|request/g);
        console.warn('Graph request rejected', String(first.extensions?.code || first.errorType || 'unspecified').replace(/[^a-z0-9_-]/gi,''), terms?.slice(0,20).join(' '));
        return {label:labels.unavailable, items:[]};
      }
      const page = data.customQuery;
      for (const edge of page.edges) {
        const node = edge.node.columns.find(column => column.key === 'linked')?.value?.data;
        if (!node?.id?.startsWith(prefix) || node.id === source || !node.key || !node.webUrl) continue;
        const url = new URL(node.webUrl);
        if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/browse/' + node.key) continue;
        items.set(node.id, {key:node.key, title:node.summary, url:url.href});
        if (items.size === 5) break;
      }
      if (!page.pageInfo.hasNextPage || items.size === 5) break;
      after = page.pageInfo.endCursor;
      if (!after || seen.has(after)) throw new Error('Invalid graph cursor');
      seen.add(after);
    } while (true);
    return {label:items.size ? labels.visible : labels.empty, items:[...items.values()]};
  } catch (error) {
    const message = String(error.message);
    console.warn(/^(Missing site context|Missing graph query key|Graph HTTP [0-9]{3}|Graph rejected query [A-Z_]*|Invalid graph cursor)$/.test(message) ? message : 'Related-work lookup failed');
    return {label:labels.unavailable, items:[]};
  }
}
