import { spawn } from 'node:child_process';

// Each operation selects a fixed source file under the deployed project.
export function runReviewer(executable, project, revision, checked = 'rev-1', outcome = 'pass') {
  return runSource(executable, project, 'review.kelft', [revision, checked, outcome]);
}

export function runOrdering(executable, project, revision, candidate) {
  return runSource(executable, project, 'ordering.kelft', [revision, candidate]);
}

export function runClassifyHttp(executable, project, ...args) {
  return runSource(executable, project, 'classify-http.kelft', args);
}

export function runPolicy(executable, project, ...args) {
  return runSource(executable, project, 'policy.kelft', args);
}

function runSource(executable, project, source, args) {
  const grouped = process.platform === 'linux';
  return collect(executable, ['run', source, '--project-root', '.', '--', ...args],
    { cwd: project, detached: grouped, windowsHide: true }, 18000);
}

export function collect(executable, args, options, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'], shell: false });
    let bytes = 0;
    const output = [];
    let stopped = false;
    function stop() {
      if (stopped) return;
      stopped = true;
      try {
        if (options.detached && child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch (error) {
        if (error.code !== 'ESRCH') reject(error);
      }
    }
    const timer = setTimeout(stop, timeoutMs);
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > 4096) stop();
        else if (stream === child.stdout) output.push(chunk);
      });
    }
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => {
      clearTimeout(timer);
      if (stopped || code !== 0) return reject(new Error('Reviewer execution failed'));
      resolve(Buffer.concat(output).toString('utf8'));
    });
  });
}

export function parseDecision(raw) {
  const value = JSON.parse(raw);
  if (!value || Object.keys(value).length !== 2 ||
      !['current', 'stale', 'failed', 'missing'].includes(value.status) ||
      typeof value.reason !== 'string' || !value.reason.trim() || value.reason.length > 1024) {
    throw new Error('Invalid decision');
  }
  return value;
}
