export function updateDraft(commands) {
  for (const {id, property, value} of commands) {
    if (property !== 'draft') continue;
    const dirty = value.fields.some(field => {
      const current = document.getElementById(field.id).value;
      return (field.trim ? current.trim() : current) !== (field.saved ?? '');
    });
    const element = document.getElementById(id);
    const result = dirty ? value.dirty : value.clean;
    if (value.property === 'disabled') element.disabled = result;
    else if (value.property === 'text') element.textContent = result;
  }
}

// Each mounted form can have one request in flight. Its fieldset stays disabled
// until the response and any history page have both been applied.
export function formRequests({message, feedback, onError}) {
  let busy = false;
  return async work => {
    if (busy) return;
    busy = true;
    try {
      applyPresentation(feedback.pending);
      await work();
      applyPresentation(feedback.success);
    } catch (error) {
      applyPresentation(feedback.failure);
      message.textContent = (error.message || feedback.fallback) + feedback.suffix;
      onError?.();
    } finally { busy = false; }
  };
}

export function applyPresentation(commands, open, onAction, onInvalid) {
  for (const {id, property, value} of commands) {
    const element = document.getElementById(id);
    switch (property) {
      case 'link':
        element.onclick = () => {
          if (new URL(value).origin === 'https://github.com') open(value);
        };
        break;
      case 'submit':
      case 'action':
        element[property === 'submit' ? 'onsubmit' : 'onclick'] = event => {
          if (property === 'submit') event.preventDefault();
          const args = {...value.args};
          for (const [key,field] of Object.entries(value.fields ?? {})) args[key] = element.elements[field].value;
          for (const [key,field] of Object.entries(value.checkboxes ?? {})) args[key] = element.elements[field].checked;
          if (value.rows) {
            const pattern = new RegExp(value.rows.pattern);
            args[value.rows.target] = document.getElementById(value.rows.field).value.split(/\r?\n/)
              .map(line => line.trim()).filter(Boolean).map(line => ({...pattern.exec(line)?.groups}));
          }
          for (const [key,field] of Object.entries(value.inputs ?? {})) args[key] = document.getElementById(field).value;
          for (const [key,field] of Object.entries(value.trimmed ?? {})) args[key] = document.getElementById(field).value.trim();
          for (const [key,field] of Object.entries(value.numbers ?? {})) args[key] = Number(document.getElementById(field).value);
          if (value.validate && !new RegExp(value.validate.pattern).test(args[value.validate.field])) {
            return onInvalid(value.validate.message);
          }
          return onAction(value.name,args);
        };
        break;
      case 'draft': break;
      case 'text': element.textContent = value; break;
      case 'disabled': element.disabled = value; break;
      case 'hidden': element.hidden = value; break;
      case 'value': element.value = value ?? ''; break;
      case 'field': element.elements[value.value].value = value.title ?? ''; break;
      case 'checkbox': element.elements[value.value].checked = value.title; break;
      case 'options':
        element.replaceChildren(...value.map(item => new Option(item.title, item.value, false, item.selected)));
        break;
      case 'checks':
        element.replaceChildren(...value.map(row => {
          const item = document.createElement('li');
          const detail = document.createElement('pre');
          detail.textContent = row.text;
          item.append(detail);
          if (row.url && new URL(row.url).origin === 'https://github.com') {
            const button = document.createElement('button');
            button.textContent = 'Open run attempt';
            button.onclick = () => open(row.url);
            item.append(button);
          }
          return item;
        }));
        break;
      default: throw new Error('Unsupported panel operation');
    }
  }
  updateDraft(commands);
}
