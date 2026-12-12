import {build} from 'esbuild';
import {decide} from '../src/rules.mjs';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../..',import.meta.url)));
const bundle=await build({entryPoints:[resolve('forge/github-picker.js')],bundle:true,format:'esm',write:false,plugins:[{name:'bridge-fixture',setup(b){b.onResolve({filter:/^@forge\/bridge$/},()=>({path:'bridge',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const router={open:()=>{}};',loader:'js'}));}}]});
const html=(await readFile('forge/static/index.html','utf8')).replace('<script defer src="panel.js"></script>','');
const script=`import {githubPicker} from '/picker.js';
const sha='a'.repeat(64),mutations=[];const get=id=>document.getElementById('browser-'+id);
const state={canEdit:true,canConfigure:true,config:{repoId:3,branch:'main'}};
const assert=(ok,m)=>{if(!ok)throw Error(m)};
async function call(action,p={}) {
 if(action==='browserState')return (await fetch('/gate',{method:'POST',body:JSON.stringify({...p,workflow:p.workflowSelected,configure:state.canConfigure})})).json();
 if(action==='beginBrowser')return {handle:'fixture',userCode:'TEST'};
 if(action==='finishBrowser')return {connected:true};
 if(action==='disconnectBrowser')return {disconnected:true};
 if(action==='observedJobs')return {items:[{name:'matrix (linux)'}],nextPage:null};
 const data={installations:[{id:2,account:'team'}],repositories:p.page===2?[{id:4,repo:'team/other'}]:[{id:3,repo:'team/app'}],branches:[{name:'main'}],workflows:[{id:9,name:'CI',workflow:'ci.yml'}],commits:[{sha,subject:'Real change'}],jobs:[{id:10,attempt:1}]};
 return {items:data[p.kind],nextPage:p.kind==='repositories'&&p.page===1?2:null};
}
const picker=githubPicker({call,mutate:async(action,data)=>mutations.push({action,data}),getState:()=>state});
async function choose(id,value){get(id).value=value;await get(id).onchange();}
try {
 await get('connect').onclick();
 assert(get('device-code').value==='TEST'&&!get('copy-code').hidden,'visible copyable code');
 let copied;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{copied=text;}}});
 await get('copy-code').onclick();assert(copied==='TEST'&&get('copy-status').textContent==='Code copied.','copy code');
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('blocked');}}});
 await get('copy-code').onclick();assert(get('device-code').selectionStart===0&&get('device-code').selectionEnd===4,'clipboard fallback');
 await get('finish').onclick();assert(get('copy-code').hidden&&get('device-code').value==='','clear approved code');await choose('installation','2');
 assert(!get('repository-more').hidden,'repository paging');await get('repository-more').onclick();
 assert(get('repository').options.length===3,'both repository pages');
 get('search').value='team/app';await get('search').oninput();assert(get('repository').options.length===2,'search');
 await choose('repository','3');await choose('branch','main');await choose('commit',sha);
 assert(get('sha').value===sha&&!get('select').disabled,'exact SHA-256 selectable');
 await get('select').onclick();assert(mutations.at(-1).data.sha===sha,'saved exact SHA');
 await choose('workflow','9');await choose('run','10');get('job').value='matrix (linux)';await get('add-job').onclick();
 assert(!get('save').disabled,'Kelft configuration gate');await get('save').onclick();
 assert(mutations.at(-1).data.checks[0].job==='matrix (linux)','matrix job saved');
 state.canConfigure=false;await picker.refreshGate();assert(get('configuration').hidden&&get('save').disabled,'nonadmin gate');
 await get('disconnect').onclick();assert(get('select').disabled&&get('repository').options.length===1,'disconnect clears choices');
 await fetch('/done',{method:'POST',body:JSON.stringify({passed:true,checks:12})});
}catch(error){await fetch('/done',{method:'POST',body:JSON.stringify({error:error.message})});}`;
let done;const result=new Promise(r=>done=r);
const server=createServer(async(req,res)=>{
 if(req.url==='/picker.js'){res.setHeader('content-type','text/javascript');res.end(bundle.outputFiles[0].text);return;}
 if(req.method==='POST'){let body='';for await(const chunk of req)body+=chunk;
  if(req.url==='/gate'){res.setHeader('content-type','application/json');res.end(JSON.stringify(decide('browserState',JSON.parse(body))));return;}
  res.end();done(JSON.parse(body));return;
 }
 res.setHeader('content-type','text/html');res.end(html.replace('</body>','<script type="module">'+script+'</script></body>'));
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const browser=process.env.BROWSER_BIN || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const child=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--user-data-dir='+resolve('build/picker-smoke-'+Date.now()),'http://127.0.0.1:'+server.address().port],{stdio:'ignore',windowsHide:true});
child.on('error',error=>done({error:error.message}));
const timeout=setTimeout(()=>done({error:'Timed out'}),45000);
try{const observed=await result;console.log(observed);if(!observed.passed)process.exitCode=1;}
finally{clearTimeout(timeout);child.kill();server.closeAllConnections();server.close();}
