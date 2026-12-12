import test from 'node:test';
import assert from 'node:assert/strict';
import {linkedWork} from '../src/related-work.mjs';

const issue = {id:'123'};
function graph(pages) {
  return () => ({cloudId:'site', siteUrl:'https://test.atlassian.net', queryKey:'test-key', request:async (_, params) => {
    assert.equal(params.params.id, 'ari:cloud:jira:site:issue/123');
    return {ok:true, json:async () => pages.shift()};
  }});
}
function page(items, endCursor) {
  return {data:{customQuery:{
    edges:items.map(data => ({node:{columns:[{key:'linked',value:{data}}]}})),
    pageInfo:{endCursor, hasNextPage:Boolean(endCursor)}
  }}};
}
test('uses visible records after a permission-filtered page and excludes another installation', async () => {
  const item = {id:'ari:cloud:jira:site:issue/2', key:'TEST-2', summary:'Fix ordering',webUrl:'https://test.atlassian.net/browse/TEST-2'};
  const other = {...item, id:'ari:cloud:jira:other:issue/2'};
  const result = await linkedWork(issue, graph([page([], 'next'),page([other,item,item])]));
  assert.deepEqual(result, {label:'Linked work',items:[{key:item.key,title:item.summary,url:item.webUrl}]});
});
test('permission-filtered empty pages and unlinked issues have identical presentation', async () => {
  const empty = {label:'No related work to show.',items:[]};
  assert.deepEqual(await linkedWork(issue, graph([page([])])),empty);
  assert.deepEqual(await linkedWork(issue, graph([page([],'next'),page([])])),empty);
});
test('a provider error returns only unavailable context', async () => {
  const unavailable = {label:'Related work is unavailable.',items:[]};
  assert.deepEqual(await linkedWork(issue, graph([{data:null,errors:[{message:'private detail'}]}])),unavailable);
  assert.deepEqual(await linkedWork(issue, () => { throw Error('timeout'); }),unavailable);
});

test('malformed graph rows are unavailable rather than an apparently empty graph', async () => {
  for (const response of [
    {data:{customQuery:{edges:[],pageInfo:null}}},
    {data:{customQuery:{edges:[{node:{columns:[]}}],pageInfo:{hasNextPage:false}}}},
    page([{id:42,key:'TEST-2',webUrl:'https://test.atlassian.net/browse/TEST-2'}])
  ]) assert.deepEqual(await linkedWork(issue,graph([response])),{label:'Related work is unavailable.',items:[]});
});

test('permission-filtered rows do not prevent following a later page', async () => {
  const first = {data:{customQuery:{edges:[{node:null},{node:{columns:[{key:'linked',value:{data:null}}]}}],pageInfo:{hasNextPage:true,endCursor:'next'}}}};
  const item={id:'ari:cloud:jira:site:issue/2',key:'TEST-2',summary:'Visible',webUrl:'https://test.atlassian.net/browse/TEST-2'};
  assert.equal((await linkedWork(issue,graph([first,page([item])]))).items[0].key,'TEST-2');
});

test('Jira REST gateway origin need not equal the tenant browser origin', async () => {
  const item={id:'ari:cloud:jira:site:issue/2',key:'TEST-2',summary:'Visible',webUrl:'https://test.atlassian.net/browse/TEST-2'};
  assert.equal((await linkedWork({...issue,self:'https://api.atlassian.com/ex/jira/site/rest/api/3/issue/123'},graph([page([item])]))).items[0].key,'TEST-2');
});

test('rejects a foreign browser origin despite a matching tenant ARI', async () => {
  const item={id:'ari:cloud:jira:site:issue/2',key:'TEST-2',summary:'Hidden',webUrl:'https://other.atlassian.net/browse/TEST-2'};
  assert.deepEqual(await linkedWork(issue,graph([page([item])])),{label:'No related work to show.',items:[]});
});

test('adds incoming links without replacing outgoing links and deduplicates both directions', async () => {
  const outgoing={id:'ari:cloud:jira:site:issue/2',key:'TEST-2',summary:'Outgoing',webUrl:'https://test.atlassian.net/browse/TEST-2'};
  const incoming={id:'ari:cloud:jira:site:issue/3',key:'TEST-3',summary:'Incoming',webUrl:'https://test.atlassian.net/browse/TEST-3'};
  assert.deepEqual((await linkedWork(issue,graph([page([outgoing,incoming,outgoing])]))).items.map(i=>i.key),['TEST-2','TEST-3']);
});

test('an incoming-only link is returned; filtered incoming rows reveal no issue', async () => {
  const incoming={id:'ari:cloud:jira:site:issue/3',key:'TEST-3',summary:'Incoming',webUrl:'https://test.atlassian.net/browse/TEST-3'};
  for (const visible of [true,false]) {
    const result=await linkedWork(issue,graph([page(visible?[incoming]:[])]));
    assert.equal(result.items.length,visible?1:0);
    assert.equal(result.label,visible?'Linked work':'No related work to show.');
  }
});
