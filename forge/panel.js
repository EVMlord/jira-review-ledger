import { invokeRemote } from '@forge/bridge';

const form = document.querySelector('form');
const revision = document.querySelector('#revision');
const result = document.querySelector('#result');

async function review() {
  revision.disabled = form.querySelector('button').disabled = true;
  result.textContent = 'Checking evidence…';
  try {
    const response = await invokeRemote({
      path: '/review', method: 'POST', body: { currentRevision: revision.value },
      headers: { 'Content-Type': 'application/json' }
    });
    const decision = response.body;
    if (response.status !== 200 || !decision?.status || !decision.reason) {
      throw new Error('Review unavailable');
    }
    result.textContent = decision.status + ' — ' + decision.reason;
  } catch {
    result.textContent = 'Review unavailable. Retry to obtain a decision.';
  } finally {
    revision.disabled = form.querySelector('button').disabled = false;
  }
}

form.addEventListener('submit', event => { event.preventDefault(); review(); });
revision.addEventListener('change', review);
review();
