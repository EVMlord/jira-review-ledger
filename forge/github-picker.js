import {router} from '@forge/bridge';

// Transport and DOM adapter. Kelft supplies the state/permission gates; the
// resolver independently verifies authorization and every persisted selection.
export function githubPicker({call,mutate,getState}) {
  const el=id=>document.getElementById('browser-'+id);
  let session='signed-out',handle,checks=[],busy=false;
  const rows={},pages={};
  const numeric=id=>Number(el(id).value);
  const selected=id=>(rows[id]??[]).find(r=>String(r.value)===el(id).value)?.data;
  const facts=()=>({session,repository:!!selected('repository'),branch:!!el('branch').value,
    workflowSelected:!!selected('workflow'),checks:checks.length>0,sha:el('sha').value});
  async function gate() {
    const result=await call('browserState',facts());
    el('save').disabled=!result.canSave;
    const cfg=getState()?.config;
    el('select').disabled=!result.canSelect || !getState()?.canEdit || cfg?.repoId!==numeric('repository') || cfg?.branch!==el('branch').value;
    el('configuration').hidden=!getState()?.canConfigure;
    el('status').textContent='Next: '+result.step+'. Repository search covers the loaded pages; use Load more for additional results.';
  }
  async function perform(work) {
    if(busy)return;
    busy=true;
    el('controls').disabled=true;
    try {await work();await gate();}
    catch(e){el('status').textContent=e.message;el('save').disabled=true;el('select').disabled=true;}
    finally {busy=false;el('controls').disabled=false;}
  }
  function draw(id) {
    const previous=el(id).value;
    const query=id==='repository'?el('search').value.toLowerCase():'';
    const items=(rows[id]??[]).filter(r=>r.title.toLowerCase().includes(query));
    el(id).replaceChildren(new Option('Choose…',''),...items.map(r=>new Option(r.title,String(r.value))));
    if(items.some(r=>String(r.value)===previous))el(id).value=previous;
    el(id+'-more').hidden=!pages[id];
  }
  function clear(...ids){for(const id of ids){rows[id]=[];pages[id]=null;draw(id);}el('sha').value='';}
  function clearChecks(){checks=[];drawChecks();}
  function drawChecks(){el('checks').replaceChildren(...checks.map((check,index)=>{
    const li=document.createElement('li');li.textContent=check.workflow+' / '+check.job+' ';
    const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';
    remove.onclick=()=>perform(async()=>{checks.splice(index,1);drawChecks();});li.append(remove);return li;
  }));}
  const kinds={installation:'installations',repository:'repositories',branch:'branches',workflow:'workflows',commit:'commits',run:'jobs'};
  function deviceCode(value='') {
    el('device-code').value=value;
    el('code-label').hidden=!value;
    el('copy-code').hidden=!value;
    el('copy-status').textContent='';
  }
  // Clipboard writes must begin directly from the click, before any resolver
  // await. The readonly input remains selectable if iframe policy blocks it.
  el('copy-code').onclick=async()=>{
    const input=el('device-code');
    if(!input.value)return;
    try {await navigator.clipboard.writeText(input.value);el('copy-status').textContent='Code copied.';}
    catch {input.focus();input.select();el('copy-status').textContent='Code selected. Press Ctrl+C (Command+C on Mac) to copy.';}
  };
  async function load(id,more=false){
    const page=more?pages[id]:1;if(!page)return;
    const p={kind:kinds[id],page,installationId:numeric('installation'),repoId:numeric('repository'),
      branch:el('branch').value,workflowId:numeric('workflow'),runId:numeric('run')};
    const result=await call(id==='job'?'observedJobs':'browseGitHub',p);
    const items=result.items.map(data=>{
      const value=id==='installation'||id==='repository'||id==='workflow'||id==='run'?data.id:id==='commit'?data.sha:data.name;
      const title=id==='installation'?data.account:id==='repository'?data.repo:id==='workflow'?data.name+' ('+data.workflow+')':
        id==='commit'?data.sha+' — '+data.subject:id==='run'?'Run '+data.id+', attempt '+data.attempt:data.name;
      return {value,title,data};
    });
    rows[id]=more?[...(rows[id]??[]),...items]:items;pages[id]=result.nextPage;draw(id);
  }
  el('connect').onclick=()=>perform(async()=>{
    const result=await call('beginBrowser');handle=result.handle;deviceCode(result.userCode);el('code').textContent='Copy this code, then open GitHub sign-in.';
    el('signin').hidden=false;el('finish').hidden=false;
  });
  el('signin').onclick=()=>router.open('https://github.com/login/device');
  el('install').onclick=()=>router.open('https://github.com/apps/review-ledger-for-jira/installations/new');
  el('finish').onclick=()=>perform(async()=>{
    const result=await call('finishBrowser',{handle});
    if(!result.connected){el('code').textContent='Approval pending. Check again in '+result.retryAfter+' seconds.';return;}
    session='ready';handle=null;deviceCode();el('code').textContent='Connected. Browsing authorization expires within eight hours.';
    el('signin').hidden=true;el('finish').hidden=true;await load('installation');
  });
  el('disconnect').onclick=()=>perform(async()=>{await call('disconnectBrowser');session='signed-out';handle=null;deviceCode();el('code').textContent='Disconnected.';el('signin').hidden=true;el('finish').hidden=true;clear(...Object.keys(kinds),'job');clearChecks();});
  el('refresh').onclick=()=>perform(async()=>{clear(...Object.keys(kinds),'job');clearChecks();await load('installation');session='ready';});
  el('installation').onchange=()=>perform(async()=>{clear('repository','branch','workflow','commit','run','job');clearChecks();if(el('installation').value)await load('repository');});
  el('repository').onchange=()=>perform(async()=>{clear('branch','workflow','commit','run','job');clearChecks();if(el('repository').value){await load('branch');await load('workflow');}});
  el('branch').onchange=()=>perform(async()=>{clear('commit','run','job');if(el('branch').value){await load('commit');if(el('workflow').value)await load('run');}});
  el('workflow').onchange=()=>perform(async()=>{clear('run','job');if(el('workflow').value&&el('branch').value)await load('run');});
  el('run').onchange=()=>perform(async()=>{clear('job');if(el('run').value)await load('job');});
  el('commit').onchange=()=>perform(async()=>{el('sha').value=selected('commit')?.sha??'';});
  el('search').oninput=()=>perform(async()=>{draw('repository');clear('branch','workflow','commit','run','job');clearChecks();});
  for(const id of [...Object.keys(kinds),'job'])el(id+'-more').onclick=()=>perform(()=>load(id,true));
  function add(job){const workflow=selected('workflow')?.workflow;if(!workflow||!job.trim())throw Error('Choose a workflow and an exact job name.');
    if(!checks.some(c=>c.workflow===workflow&&c.job===job))checks.push({workflow,job});drawChecks();}
  el('add-job').onclick=()=>perform(async()=>add(el('job').value));
  el('add-new').onclick=()=>perform(async()=>add(el('new-job').value.trim()));
  el('copy').onclick=()=>perform(async()=>{if(!el('sha').value)throw Error('Select a commit first.');
    try{await navigator.clipboard.writeText(el('sha').value);}catch{el('sha').focus();el('sha').select();throw Error('Browser blocked clipboard access. The full SHA is selected; copy it with Ctrl+C.');}});
  el('select').onclick=()=>perform(async()=>{
    const cfg=getState()?.config;
    if(cfg?.repoId!==numeric('repository')||cfg?.branch!==el('branch').value)throw Error('Choose the review’s configured repository and trusted branch.');
    await mutate('selectCommit',{sha:el('sha').value});
  });
  el('save').onclick=()=>perform(()=>mutate('saveBrowser',{repoId:numeric('repository'),branch:el('branch').value,checks,
    projectPolicy:el('policy').value,override:el('override').value,dispatch:el('dispatch').checked}));
  return {refreshGate:()=>perform(async()=>{})};
}
