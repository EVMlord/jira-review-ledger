export function applyPresentation(commands, open) {
  for (const {id, property, value} of commands) {
    const element = document.getElementById(id);
    switch (property) {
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
}
