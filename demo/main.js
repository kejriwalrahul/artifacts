import { createSankeyDiagram } from 'sankey-plus';
import './style.css';

const editor = document.querySelector('#editor');
const source = document.querySelector('#source');
const fileInput = document.querySelector('#file');
const status = document.querySelector('#status');
const preview = document.querySelector('#preview');
const branches = document.querySelector('#branches');
const branchControls = document.querySelector('#branch-controls');

let previewUrl;
let requestId = 0;
const collapsed = new Set();

function showView(diagram, focusedId) {
  const { svg, controls } = diagram.view(collapsed);
  const nextUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  preview.src = nextUrl;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = nextUrl;
  preview.hidden = false;

  let focusTarget;
  branchControls.replaceChildren(...controls.map(({ id, collapsed: isCollapsed }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-controls', preview.id);
    button.setAttribute('aria-expanded', String(!isCollapsed));
    button.textContent = `${isCollapsed ? 'Expand' : 'Collapse'} ${id}`;
    button.addEventListener('click', () => {
      if (isCollapsed) collapsed.delete(id);
      else collapsed.add(id);
      showView(diagram, id);
    });
    if (id === focusedId) focusTarget = button;
    return button;
  }));
  branches.hidden = controls.length === 0;
  focusTarget?.focus({ preventScroll: true });
}

function clearPreview() {
  preview.hidden = true;
  preview.removeAttribute('src');
  branches.hidden = true;
  branchControls.replaceChildren();
  collapsed.clear();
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
    const diagram = await createSankeyDiagram(definition);
    if (id !== requestId) return;

    showView(diagram);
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
