import labels from './related-work-labels.mjs';

const query = `query ReviewLedger_linkedIssues($queryKey:String!, $params:CypherRequestParams, $after:String) {
  customQuery(queryKey:$queryKey, queryParams:$params, first:25, after:$after) {
    edges { node { columns { key value { ... on CypherQueryResultNode {
      data { __typename ... on JiraWorkItem { id key summary webUrl } }
    } } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

export async function linkedWork(issue, loadContext) {
  const diagnostic = {pages:0, rows:0, filtered:0, foreignSite:0, self:0, rejectedUrl:0, duplicates:0, visible:0};
  try {
    const {cloudId, queryKey, request, siteUrl} = await loadContext();
    if (!cloudId || !queryKey) throw new Error(cloudId ? 'Missing graph query key' : 'Missing site context');
    const site = new URL(siteUrl);
    if (site.protocol !== 'https:' || site.username || site.password) throw new Error('Missing site context');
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
      const page = data?.customQuery;
      if (!page || !Array.isArray(page.edges) || typeof page.pageInfo?.hasNextPage !== 'boolean') {
        throw new Error('Invalid graph response shape');
      }
      diagnostic.pages++;
      for (const edge of page.edges) {
        diagnostic.rows++;
        if (edge?.node == null) { diagnostic.filtered++; continue; }
        const columns = edge.node.columns;
        if (!Array.isArray(columns)) throw new Error('Invalid graph response shape');
        const column = columns.find(column => column?.key === 'linked');
        if (!column) throw new Error('Invalid graph response shape');
        if (column.value == null || column.value.data == null) { diagnostic.filtered++; continue; }
        const node = column.value.data;
        if (node.__typename && node.__typename !== 'JiraWorkItem') throw new Error('Invalid graph response shape');
        if (typeof node.id !== 'string' || typeof node.key !== 'string' || !node.key ||
            typeof node.webUrl !== 'string') throw new Error('Invalid graph response shape');
        if (!node.id.startsWith(prefix)) { diagnostic.foreignSite++; continue; }
        if (node.id === source) { diagnostic.self++; continue; }
        let url;
        try { url = new URL(node.webUrl); } catch { diagnostic.rejectedUrl++; continue; }
        // Use the authenticated Jira serverInfo baseUrl, not REST self (which
        // can use the API gateway). Both tenant ARI and browser origin must match.
        if (url.protocol !== 'https:' || url.username || url.password || url.origin !== site.origin ||
            url.pathname !== '/browse/' + node.key) { diagnostic.rejectedUrl++; continue; }
        if (items.has(node.id)) diagnostic.duplicates++;
        items.set(node.id, {key:node.key, title:node.summary, url:url.href});
        if (items.size === 5) break;
      }
      if (!page.pageInfo.hasNextPage || items.size === 5) break;
      after = page.pageInfo.endCursor;
      if (!after || seen.has(after)) throw new Error('Invalid graph cursor');
      seen.add(after);
    } while (true);
    diagnostic.visible = items.size;
    return {label:items.size ? labels.visible : labels.empty, items:[...items.values()]};
  } catch (error) {
    const message = String(error.message);
    console.warn(/^(Missing site context|Missing graph query key|Graph HTTP [0-9]{3}|Graph rejected query [A-Z_]*|Invalid graph cursor|Invalid graph response shape)$/.test(message) ? message : 'Related-work lookup failed');
    return {label:labels.unavailable, items:[]};
  } finally {
    // Counts only: no query parameters, issue titles, URLs or caller identifiers.
    console.info('Related-work response counts', diagnostic);
  }
}
