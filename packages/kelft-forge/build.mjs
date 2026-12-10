import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const compilerCommit = 'f567c21684362db37e0aa0a68e71e7614502c45a';

/** Stage the public emitter, JSON library and binding in an isolated project. */
export async function stageProject({directory = tmpdir(), source = process.env.KELFT_SOURCE} = {}) {
  await mkdir(directory, {recursive:true});
  const stage = await mkdtemp(join(resolve(directory), 'review-browser-'));
  if (!source) {
    source = join(stage, 'compiler');
    execFileSync('git', ['clone', '--depth=1', '--branch', 'v0.1.0-alpha.2', '--no-checkout',
      'https://github.com/kelftlang/kelft.git', source], {stdio:'inherit'});
  }
  execFileSync('git', ['archive', '-o', join(stage, 'source.tar'), compilerCommit, 'selfhost', 'stdlib'],
    {cwd:source, stdio:'inherit'});
  execFileSync('tar', ['-xf', 'source.tar'], {cwd:stage, stdio:'inherit'});
  await copyFile(fileURLToPath(new URL('./bridge.kelft', import.meta.url)), join(stage, 'bridge.kelft'));
  await mkdir(join(stage, 'out'));
  await writeFile(join(stage, 'capabilities.json'), JSON.stringify({read:['.'],write:['out']}));
  return stage;
}

export function runBuild(stage, driver) {
  execFileSync(process.env.KELFT_BIN || 'kelft', ['run', driver, '--project-root', '.',
    '--capabilities', 'capabilities.json'], {cwd:stage, stdio:'inherit'});
}
