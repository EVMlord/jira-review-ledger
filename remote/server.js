import { createServer } from 'node:http';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createReviewer } from './handler.js';
import { runReviewer, runOrdering, runPolicy, runClassifyHttp } from './reviewer.js';

export function buildServer(...options) {
  const handle = createReviewer(...options);
  return createServer({headersTimeout:5000, requestTimeout:10000, maxHeaderSize:16384}, async (req, res) => {
    const response = await handle({method:req.method, path:req.url, headers:req.headers, body:req});
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { REVIEW_LEDGER_APP_ID, KELFT_BIN, REVIEW_PROJECT } = process.env;
  if (![KELFT_BIN, REVIEW_PROJECT].every(path => path && isAbsolute(path))) {
    throw new Error('Set absolute KELFT_BIN and REVIEW_PROJECT paths');
  }
  const port = Number(process.env.REVIEW_LEDGER_PORT ?? 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid reviewer port');
  buildServer(REVIEW_LEDGER_APP_ID, (...args) => runReviewer(KELFT_BIN, REVIEW_PROJECT, ...args),
    undefined, (...args) => runOrdering(KELFT_BIN, REVIEW_PROJECT, ...args),
    (...args) => runPolicy(KELFT_BIN, REVIEW_PROJECT, ...args),
    (...args) => runClassifyHttp(KELFT_BIN, REVIEW_PROJECT, ...args), process.env.REVIEW_LEDGER_JUDGE_APP_ID)
    .listen(port, '127.0.0.1');
}
