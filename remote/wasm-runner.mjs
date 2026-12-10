import { readFile } from 'node:fs/promises';
import { WASI } from 'node:wasi';

const [operation, ...args] = process.argv.slice(2);
if (!['review', 'ordering', 'policy', 'classify-http'].includes(operation)) {
  throw new Error('Unknown reviewer program');
}
const binary = await readFile(new URL('./wasm/' + operation + '.wasm', import.meta.url));
const wasi = new WASI({version:'preview1', args:[operation, ...args], env:{}, preopens:{}});
const {instance} = await WebAssembly.instantiate(binary, wasi.getImportObject());
process.exitCode = wasi.start(instance);
