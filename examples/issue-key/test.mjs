import assert from 'node:assert/strict';
import test from 'node:test';
import {executeModule} from '@evmlord/kelft-forge-binding/worker';
import image from './src/image.mjs';
const module = new WebAssembly.Module(Buffer.from(image,'base64'));
const commands = event => executeModule(module,{schemaVersion:'0.2',state:{},event}).commands;
test('issue key round trip and retry', () => {
  assert.deepEqual(commands({type:'show'}).at(-1),{type:'invoke',action:'issueKey'});
  for (const data of ['KAN-5','KAN-6']) {
    assert.deepEqual(commands({type:'loaded',data}),[{type:'render',text:data,pending:false}]);
  }
  assert.match(commands({type:'error'})[0].text,/Try again/);
});
