import test from 'node:test';
import assert from 'node:assert/strict';
import {linkedWork} from '../src/related-work.mjs';

const issue = {id:'123'};
function graph(pages) {
  return () => ({cloudId:'site', queryKey:'test-key', request:async (_, params) => {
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
