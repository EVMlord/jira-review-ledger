// Only correctness tests in the disposable CI guest may use a longer allowance.
// Production server imports reviewer.js directly and retains its 18-second limit.
import * as production from '../reviewer.js';
const allowance = process.env.KELFT_TEST_NATIVE_TIMEOUT_MS;
if (allowance !== undefined && allowance !== '120000') {
  throw new Error('KELFT_TEST_NATIVE_TIMEOUT_MS must be absent or exactly 120000');
}
if (allowance) console.log('Native correctness mode: 120s per invocation; not production-latency certification.');
function runner(name, source) {
  if (!allowance) return production[name];
  return (executable, project, ...args) => production.collect(executable,
    ['run', source, '--project-root', '.', '--', ...args],
    {cwd:project, detached:process.platform === 'linux', windowsHide:true}, 120000);
}
const review = runner('runReviewer', 'review.kelft');
export const runReviewer = (executable, project, revision, checked = 'rev-1', outcome = 'pass') =>
  review(executable, project, revision, checked, outcome);
export const runOrdering = runner('runOrdering', 'ordering.kelft');
export const runPolicy = runner('runPolicy', 'policy.kelft');
export const runClassifyHttp = runner('runClassifyHttp', 'classify-http.kelft');
