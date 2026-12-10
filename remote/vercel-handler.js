import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReviewer } from './handler.js';
import { collect } from './reviewer.js';

export function wasmReviewer(appId, root, keys, judgeAppId) {
  const runner = join(root, 'wasm-runner.mjs');
  const run = name => (...args) => collect(process.execPath,
    ['--disable-warning=ExperimentalWarning', runner, name, ...args],
    {cwd:root, windowsHide:true}, 18000);
  return createReviewer(appId,
    revision => run('review')(revision, 'rev-1', 'pass'),
    keys, run('ordering'), run('policy'), run('classify-http'), judgeAppId);
}

let handle;
export function handleRequest(request) {
  handle ??= wasmReviewer(process.env.REVIEW_LEDGER_APP_ID, fileURLToPath(new URL('.', import.meta.url)),
    undefined, process.env.REVIEW_LEDGER_JUDGE_APP_ID);
  const { pathname } = new URL(request.url);
  const path = pathname.startsWith('/api/') ? pathname.slice(4) : pathname;
  return handle({path, method:request.method, headers:Object.fromEntries(request.headers),
    body:request.body ?? []});
}
