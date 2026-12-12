import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const directory=dirname(fileURLToPath(import.meta.url));
const root=resolve(directory,'..');
const words=process.argv.slice(2);
const preview=words[0]==='--preview-source' && words.length===2;
const check=words.length===1 && words[0]==='--check';
if(words.length && !preview && !check) throw new Error('Use no arguments, --check, or --preview-source PATH');
const source=preview?resolve(words[1]):join(directory,'landing-core.kelft');
await mkdir(join(root,'build'),{recursive:true});
const stage=await mkdtemp(join(root,'build/landing-render-'));
await copyFile(source,join(stage,'landing-core.kelft'));
await copyFile(join(directory,'policy.json'),join(stage,'policy.json'));
const executable=process.env.KELFT_BIN || 'kelft';
const raw=execFileSync(executable,['run','landing-core.kelft','--project-root','.',
  '--capabilities','policy.json','--','build'],{cwd:stage,encoding:'utf8',
  maxBuffer:2*1024*1024,timeout:120000,windowsHide:true});
const bundle=JSON.parse(raw);
const files=['index.html','styles.css','demo-preview.svg','favicon.svg'];
if(!bundle || Array.isArray(bundle) || Object.keys(bundle).sort().join()!==[...files].sort().join()) {
  throw new Error('The renderer must return exactly the four declared artifacts');
}
const destination=preview?join(root,'build/landing-preview'):join(root,'remote/public');
if(!check) await mkdir(destination,{recursive:true});
const report={source:source.slice(root.length+1),preview,files:{}};
for(const name of files) {
  const text=bundle[name];
  if(typeof text!=='string' || !text.length || text.includes('\0') || text.includes('\r') || !text.endsWith('\n')) {
    throw new Error(`Invalid UTF-8/LF text artifact: ${name}`);
  }
  if(check) {
    if(await readFile(join(destination,name),'utf8')!==text) throw new Error(`Generated artifact differs: ${name}`);
  } else await writeFile(join(destination,name),text,'utf8');
  report.files[name]={bytes:Buffer.byteLength(text),sha256:createHash('sha256').update(text).digest('hex')};
}
console.log(JSON.stringify(report,null,2));
