import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const site=process.argv[2]?resolve(process.argv[2]):join(root,'remote/public');
await mkdir(join(root,'build'),{recursive:true});
const profile=await mkdtemp(join(root,'build/landing-browser-'));
const captures=join(root,'build/landing-preview-checks');
await mkdir(captures,{recursive:true});
const browser=process.env.BROWSER_BIN || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const child=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run',
  '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
let launchError;
child.on('error',error=>{launchError=error;});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let socket;
try {
  let port;
  for(let i=0;i<200;i++) {
    if(launchError) throw launchError;
    try {port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break;} catch {}
    await pause(100);
  }
  assert.ok(port,'Browser debugging port');
  const targets=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target=targets.find(t=>t.type==='page');
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let id=0;
  const pending=new Map(),network=[],errors=[];
  socket.addEventListener('message',event=>{
    const data=JSON.parse(event.data);
    if(data.id) {
      const request=pending.get(data.id);
      if(request){pending.delete(data.id);clearTimeout(request.timer);data.error?request.reject(new Error(data.error.message)):request.resolve(data.result);}
    } else if(data.method==='Network.requestWillBeSent') network.push(data.params.request.url);
    else if(data.method==='Runtime.exceptionThrown') errors.push(data.params.exceptionDetails.text);
  });
  function call(method,params={}) {
    return new Promise((resolve,reject)=>{
      const key=++id;
      const timer=setTimeout(()=>{pending.delete(key);reject(new Error(`CDP timeout: ${method}`));},20000);
      pending.set(key,{resolve,reject,timer});socket.send(JSON.stringify({id:key,method,params}));
    });
  }
  async function evaluate(expression) {
    const result=await call('Runtime.evaluate',{expression,returnByValue:true});
    if(result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  }
  await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
  const reports=[];
  for(const [name,width,height] of [['desktop',1440,1000],['mobile',390,844],['narrow',320,800]]) {
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await call('Page.navigate',{url:pathToFileURL(join(site,'index.html')).href});
    for(let i=0;i<100;i++){if(await evaluate('document.readyState')==='complete')break;await pause(100);}
    const report=await evaluate(`(() => ({
      title:document.title,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,
      h1:document.querySelector('h1')?.innerText,
      links:[...document.querySelectorAll('a')].map(a=>({text:a.textContent.trim(),href:a.getAttribute('href')})),
      brokenAnchors:[...document.querySelectorAll('a[href^="#"]')].filter(a=>!document.getElementById(a.hash.slice(1))).map(a=>a.hash),
      images:[...document.images].map(i=>({alt:i.alt,hasAlt:i.hasAttribute('alt'),loaded:i.complete&&i.naturalWidth>0,decorativeWithLinkText:i.alt===''&&!!i.closest('a')?.textContent.trim()})),
      clippedText:[...document.querySelectorAll('h1,h2,h3,p,a,li')].filter(e=>e.getBoundingClientRect().width>0&&e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).overflowX==='hidden').map(e=>e.textContent.slice(0,80))
    }))()`);
    assert.ok(report.scrollWidth<=width+1,`${name} horizontal overflow: ${report.scrollWidth}`);
    assert.equal(report.brokenAnchors.length,0,`${name} broken internal links`);
    assert.equal(report.clippedText.length,0,`${name} clipped text`);
    assert.ok(report.images.every(i=>i.loaded&&i.hasAlt&&(i.alt.trim()||i.decorativeWithLinkText)),`${name} image loading/alt text`);
    const metrics=await call('Page.getLayoutMetrics');
    const fullHeight=Math.ceil(metrics.cssContentSize.height);
    const capture=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,
      clip:{x:0,y:0,width,height:Math.min(fullHeight,9000),scale:1}});
    await writeFile(join(captures,name+'.png'),Buffer.from(capture.data,'base64'));
    reports.push({name,width,height:fullHeight,...report});
  }
  await call('Page.navigate',{url:pathToFileURL(join(site,'index.html')).href});await pause(300);
  await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  const focus=await evaluate(`({text:document.activeElement?.textContent,href:document.activeElement?.getAttribute('href'),top:document.activeElement?.getBoundingClientRect().top})`);
  assert.match(focus.text,/skip/i);assert.ok(focus.top>=0,'Skip link visible on keyboard focus');
  assert.equal(errors.length,0,'Browser errors');
  assert.ok(network.every(url=>url.startsWith('file:')||url.startsWith('data:')),'No automatic third-party requests');
  await writeFile(join(captures,'report.json'),JSON.stringify({reports,focus,network,errors},null,2)+'\n');
  console.log(JSON.stringify({passed:true,viewports:reports.map(r=>({name:r.name,width:r.width,height:r.height})),keyboardFocus:focus.text,externalRequests:0,captures},null,2));
} finally {socket?.close();child.kill();}
