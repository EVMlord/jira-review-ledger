import {copyFile, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {build} from 'esbuild';
import {stageProject, runBuild} from '@evmlord/kelft-forge-binding/build';

const stage = await stageProject();
for (const name of ['panel.kelft','build-panel.kelft']) await copyFile(name,join(stage,name));
runBuild(stage,'build-panel.kelft');
const binary = await readFile(join(stage,'out/panel.wasm'));
await writeFile('src/image.mjs', 'export default '+JSON.stringify(binary.toString('base64'))+';\n');
await build({entryPoints:['browser.mjs'],bundle:true,outfile:'static/panel.js'});
