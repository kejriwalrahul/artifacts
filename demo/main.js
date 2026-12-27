import { createSankeyDiagram } from 'sankey-plus';
import './style.css';

const editor = document.querySelector('#editor');
const source = document.querySelector('#source');
const fileInput = document.querySelector('#file');
const status = document.querySelector('#status');
const preview = document.querySelector('#preview');
const frame = document.querySelector('#diagram');
const hint = document.querySelector('#preview-hint');
const branchControls = document.querySelector('#branch-controls');

let previewUrl;
let requestId = 0;
const collapsed = new Set();

function showView(diagram, focusedId) {
  const { svg, aspectRatio, controls } = diagram.view(collapsed);
  const nextUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  preview.src = nextUrl;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = nextUrl;
  frame.style.aspectRatio = String(aspectRatio);
  frame.hidden = false;

  let focusTarget;
  branchControls.replaceChildren(...controls.map(({ id, collapsed: isCollapsed, bounds }) => {
    const button = document.createElement('button');
    button.type = 'button';
    for (const [property, value] of Object.entries(bounds)) {
      button.style[property] = `${value * 100}%`;
    }
    button.setAttribute('aria-controls', preview.id);
    button.setAttribute('aria-expanded', String(!isCollapsed));
    const label = `${isCollapsed ? 'Expand' : 'Collapse'} ${id}`;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.addEventListener('click', () => {
      if (isCollapsed) collapsed.delete(id);
      else collapsed.add(id);
      showView(diagram, id);
    });
    if (id === focusedId) focusTarget = button;
    return button;
  }));
  hint.hidden = controls.length === 0;
  focusTarget?.focus({ preventScroll: true });
}

function clearPreview() {
  frame.hidden = true;
  hint.hidden = true;
  preview.removeAttribute('src');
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
