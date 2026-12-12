import {readdirSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cwd=fileURLToPath(new URL('.',import.meta.url));
const compiler=process.env.KELFT_BIN || 'kelft';
for(const name of readdirSync(new URL('./fixtures/',import.meta.url)).filter(n=>n.endsWith('.json')).sort()) {
  const fixture=JSON.parse(readFileSync(new URL('./fixtures/'+name,import.meta.url)));
  const result=spawnSync(compiler,['run','browser-core.kelft','--project-root','.',
    '--capabilities','policy.json','--',...fixture.args],{cwd,encoding:'utf8'});
  if(result.error || result.status!==fixture.exit || result.stdout!==fixture.stdout || result.stderr!==fixture.stderr) {
    throw new Error('Fixture failed: '+name+'\n'+(result.error?.message??result.stderr));
  }
  console.log('PASS '+name);
}
