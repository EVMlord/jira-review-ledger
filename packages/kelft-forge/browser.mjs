// Each transition runs in a fresh worker so a deadline can interrupt Wasm execution.
export async function dispatch(workerUrl, binary, state, event) {
  const worker = new Worker(workerUrl);
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Review timed out')), 5000);
      worker.onerror = () => { clearTimeout(timer); reject(new Error('Review worker failed')); };
      worker.onmessage = ({data}) => {
        clearTimeout(timer);
        if (data.error) reject(new Error(data.error));
        else resolve(data.result);
      };
      worker.postMessage({id:1, binary, input:{schemaVersion:'0.2', state, event}});
    });
  } finally { worker.terminate(); }
}

export function mountActionPanel({button, output, binaryUrl, workerUrl, startEvent, actions, transition,
  successEvent = 'decision', retryMessage = 'Retry Review evidence.'}) {
  let generation = 0;
  let binary;
  button.hidden = false;
  button.onclick = async () => {
    const current = ++generation;
    button.disabled = true;
    try {
      if (!transition && !binary) {
        const response = await fetch(binaryUrl);
        if (!response.ok) throw new Error('Review module unavailable');
        binary = await response.arrayBuffer();
      }
      let event = {type:startEvent};
      let state = {};
      while (event && current === generation) {
        const result = transition ? await transition(state,event) : await dispatch(workerUrl, binary, state, event);
        state = result.state;
        event = null;
        for (const command of result.commands) {
          if (current !== generation) return;
          if (command.type === 'render') {
            output.textContent = command.text;
            button.disabled = command.pending;
          } else if (command.type === 'invoke' && Object.hasOwn(actions, command.action)) {
            try { event = {type:successEvent, data:await actions[command.action]()}; }
            catch { event = {type:'error'}; }
          } else throw new Error('Unknown review command');
        }
      }
    } catch (error) {
      if (current === generation) {
        const detail = error.name === 'SecurityError' ? 'The browser blocked the review worker.' :
          error.message === 'Failed to fetch' ? 'The review module could not be fetched.' : error.message;
        output.textContent = detail + ' ' + retryMessage;
        button.disabled = false;
      }
    }
  };
  return () => { generation++; output.textContent = ''; button.disabled = false; };
}
