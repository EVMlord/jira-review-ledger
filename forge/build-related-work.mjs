import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// The accepted presenter has three possible inputs. Materialize its exact
// output for each during packaging so the Forge function needs no subprocess.
const cwd = fileURLToPath(new URL('../related-work/', import.meta.url));
const labels = {};
for (const state of ['visible', 'empty', 'unavailable']) {
  const output = execFileSync(process.env.KELFT_BIN || 'kelft',
    ['run', 'related-work-core.kelft', '--project-root', '.', '--', state], {cwd, encoding:'utf8'});
  if (!/^[^\r\n]+\r?\n$/.test(output)) throw new Error('Invalid related-work output for ' + state);
  labels[state] = output.trimEnd();
}
writeFileSync(new URL('./src/related-work-labels.mjs', import.meta.url),
  '// Generated from the accepted related-work-core.kelft.\nexport default ' + JSON.stringify(labels,null,2) + ';\n');
