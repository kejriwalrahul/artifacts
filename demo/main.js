import { renderSankey } from 'sankey-plus';
import './style.css';

const editor = document.querySelector('#editor');
const source = document.querySelector('#source');
const fileInput = document.querySelector('#file');
const status = document.querySelector('#status');
const preview = document.querySelector('#preview');

let previewUrl;
let requestId = 0;

function clearPreview() {
  preview.hidden = true;
  preview.removeAttribute('src');
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  }
}

async function updatePreview(readSource, pendingMessage) {
  const id = ++requestId;
  clearPreview();
  status.textContent = pendingMessage;

  try {
    const definition = await readSource();
    if (id !== requestId) return;
    source.value = definition;
    status.textContent = 'Rendering...';
    const svg = await renderSankey(definition);
    if (id !== requestId) return;

    previewUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    preview.src = previewUrl;
    preview.hidden = false;
    status.textContent = 'Diagram rendered.';
  } catch (error) {
    if (id !== requestId) return;
    status.textContent = `Could not preview diagram: ${error.message}`;
  }
}

function renderEditor() {
  return updatePreview(() => source.value, 'Rendering...');
}

editor.addEventListener('submit', (event) => {
  event.preventDefault();
  renderEditor();
});

fileInput.addEventListener('change', () => {
  const [file] = fileInput.files;
  if (!file) return;
  fileInput.value = '';
  updatePreview(() => file.text(), 'Reading file...');
});

renderEditor();
