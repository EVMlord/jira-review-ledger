import test from 'node:test';
import assert from 'node:assert/strict';
import {stepPrivacy} from '../src/privacy-cycle.mjs';
import {acceptanceIdentity, migrateRecord, verifiedConfig} from '../src/privacy-record.mjs';
import {presentHistory} from '../src/rules.mjs';
import {readReview} from '../src/agent-review.mjs';

const start = Date.UTC(2026,0,20);
const acceptedAt = new Date(start-86400000).toISOString();
function fixture() {
  const state = new Map(), ordering = new Map(), entities = new Map(), reports = [];
  const cfg = {id:'config', githubAdminId:99, repoId:17};
  const acceptance = {actor:'closed',at:acceptedAt,config:cfg,revision:'r1',rows:[],commit:'a',
    policy:'Any',criterion:'same requirement',identity:'legacy hash',previous:0};
  ordering.set('slot1',{seq:1,lastAcceptance:1,actor:'closed',acceptance:{actor:'closed',at:acceptedAt,run:{id:'e1'}}});
  entities.set('project',{marker:1,record:{seq:1,actor:'admin',repositories:[cfg,{id:'unverified'}]}});
  entities.set('issue',{marker:1,record:{seq:1,actor:'current',acceptance}});
  const io = {get:key=>state.get(key), set:(key,value)=>state.set(key,value),remove:key=>state.delete(key),
    list:prefix=>({results:[...state].filter(([key])=>key.startsWith(prefix)).map(([key,value])=>({key,value}))}),
    page(entity,cursor) {
      const source = [...(entity ? entities : ordering)];
      const i = cursor ?? 0;
      return {results:source.slice(i,i+1).map(([key,value])=>({key,value,createdAt:start})),
        nextCursor:i+1 < source.length ? i+1 : undefined};
    },
    replace:(entity,key,value)=>(entity ? entities : ordering).set(key,value),
    report(accounts) { reports.push(accounts); return [{accountId:'closed',status:'closed'},{accountId:'current',status:'updated'}]; }
  };
  return {state,ordering,entities,io,reports,acceptance};
}

test('historical inventory reports the oldest timestamp and erases just the closed reviewer',async()=>{
  const f=fixture(), other=fixture();
  for (let i=0;i<60;i++) {
    await stepPrivacy(f.io,start+i*60000);
    if (f.state.get('privacy:checkpoint')?.completedAt) break;
    if (f.state.get('privacy:checkpoint')?.phase==='erase-kvs') {
      f.ordering.set('slot2',{seq:2,actor:'current',lastAcceptance:1,acceptance:null});
    }
  }
  assert.ok(f.state.get('privacy:checkpoint').completedAt);
  assert.equal(f.reports.length,1);
  assert.deepEqual(f.reports[0].map(a=>a.accountId).sort(),['admin','closed','current']);
  assert.equal(f.reports[0].find(a=>a.accountId==='closed').updatedAt,acceptedAt);
  assert.deepEqual(f.ordering.get('slot1'),{seq:1,lastAcceptance:1,acceptance:{at:acceptedAt,run:{id:'e1'}}});
  assert.equal(f.ordering.get('slot2').actor,'current');
  const {record} = f.entities.get('issue');
  assert.equal(record.actor,'current');
  assert.equal(record.acceptance.actor,undefined);
  assert.equal(record.acceptance.identity,acceptanceIdentity(f.acceptance));
  assert.deepEqual(f.entities.get('project').record.repositories,[{id:'config',repoId:17,connectionVerified:true},{id:'unverified'}]);
  assert.deepEqual(migrateRecord(record,new Set(['closed'])),record);
  assert.equal(other.entities.get('issue').record.acceptance.actor,'closed');
  assert.deepEqual([...f.state.keys()],['privacy:checkpoint']);
});

test('panel history labels the erased actor and the agent and MCP action retain the same evidence',async()=>{
  const before = {seq:1,requirement:'original',actor:'former-account-id',lastAcceptance:1,
    run:{id:'r1',at:acceptedAt,revision:'original',outcome:'pass',candidate:'original-v1',check:'sort'},
    acceptance:{actor:'former-account-id',at:acceptedAt,revision:'original',previous:0,
      run:{id:'r1',candidate:'original-v1',check:'sort'}}};
  const after = migrateRecord(before,new Set(['former-account-id']));
  const page=presentHistory({records:[after.acceptance],cursor:0},'ordering');
  assert.match(page.lines[0],/Former reviewer/);
  assert.doesNotMatch(JSON.stringify(page),/former-account-id/);
  async function review(slot) {
    return readReview({issueKey:'KAN-1',workflow:'ordering'},{
      getIssue:async()=>({key:'KAN-1',id:'1'}),store:{get:key=>key.endsWith(':1') ? slot : undefined},
      native:async()=>({status:'current',reason:'same revision'})
    });
  }
  assert.deepEqual(await review(after),await review(before));
});

test('throttling and interrupted erasure resume with the original inventory',async()=>{
  const f=fixture();
  let time=start;
  while (f.state.get('privacy:checkpoint')?.phase!=='report') await stepPrivacy(f.io,time+=60000);
  const report=f.io.report;
  f.io.report=()=>{throw {status:429,headers:{get:()=> '900'}};};
  await stepPrivacy(f.io,time+=60000);
  f.io.report=report;
  assert.equal(await stepPrivacy(f.io,time+60000),false);
  assert.equal(f.reports.length,0);
  time+=900000;
  while (f.state.get('privacy:checkpoint').phase!=='erase-kvs') await stepPrivacy(f.io,time+=60000);
  const replace=f.io.replace;
  f.io.replace=()=>{throw new Error('injected failure');};
  await assert.rejects(stepPrivacy(f.io,time+=60000),/injected failure/);
  assert.equal(f.state.get('privacy:checkpoint').phase,'erase-kvs');
  f.io.replace=replace;
  await stepPrivacy(f.io,time+=60000);
  assert.equal(f.ordering.get('slot1').actor,undefined);
  assert.equal(verifiedConfig({githubAdminId:0}).connectionVerified,undefined);
});
