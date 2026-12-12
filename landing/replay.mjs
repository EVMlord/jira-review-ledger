import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Replays the accepted fixture contracts using only the public compiler.
// It neither loads the authoring configuration nor invokes a model/provider.
const cwd=fileURLToPath(new URL('.',import.meta.url));
const compiler=process.env.KELFT_BIN || 'kelft';
for(const name of readdirSync(new URL('./fixtures/',import.meta.url)).filter(n=>n.endsWith('.json')).sort()) {
  const fixture=JSON.parse(readFileSync(new URL('./fixtures/'+name,import.meta.url)));
  const result=spawnSync(compiler,['run','landing-core.kelft','--project-root','.',
    '--capabilities','policy.json','--',...fixture.args],{cwd,encoding:'utf8',timeout:120000,windowsHide:true});
  assert.ifError(result.error);
  assert.equal(result.status,fixture.exit,`${name} exit: ${result.stderr}`);
  assert.equal(result.stdout,fixture.stdout,`${name} stdout`);
  assert.equal(result.stderr,fixture.stderr,`${name} stderr`);
  console.log('PASS '+name);
}
