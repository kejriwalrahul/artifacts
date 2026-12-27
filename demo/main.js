import { createSankeyDiagram } from 'sankey-plus';
import './style.css';

const editor = document.querySelector('#editor');
const source = document.querySelector('#source');
const fileInput = document.querySelector('#file');
const status = document.querySelector('#status');
const preview = document.querySelector('#preview');
const viewport = document.querySelector('#diagram-viewport');
const frame = document.querySelector('#diagram');
const hint = document.querySelector('#preview-hint');
const branchControls = document.querySelector('#branch-controls');

let previewUrl;
let requestId = 0;
const sourceKey = 'artifacts:sankey-plus:source';

function saveSource() {
  try {
    localStorage.setItem(sourceKey, source.value);
  } catch (error) {
    console.warn('Could not save the Sankey++ draft in local storage.', error);
  }
}

function restoreSource() {
  try {
    const saved = localStorage.getItem(sourceKey);
    if (saved !== null) source.value = saved;
  } catch (error) {
    console.warn('Could not restore the Sankey++ draft from local storage.', error);
  }
}

function showView(diagram, collapsed = new Set(), focusedId) {
  const { svg, width, aspectRatio, controls } = diagram.view(collapsed);
  const nextUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  preview.src = nextUrl;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = nextUrl;
  frame.style.width = `${width}px`;
  frame.style.aspectRatio = String(aspectRatio);
  viewport.hidden = false;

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
      const next = new Set(collapsed);
      if (isCollapsed) next.delete(id);
      else next.add(id);
      try {
        showView(diagram, next, id);
        status.textContent = 'Diagram rendered.';
      } catch (error) {
        status.textContent = `Could not redraw diagram: ${error.message}`;
      }
    });
    if (id === focusedId) focusTarget = button;
    return button;
  }));
  hint.hidden = controls.length === 0;
  if (focusTarget) {
    focusTarget.focus({ preventScroll: true });
    focusTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function clearPreview() {
  viewport.scrollTo(0, 0);
  viewport.hidden = true;
  hint.hidden = true;
  preview.removeAttribute('src');
  branchControls.replaceChildren();
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  }
}

async function updatePreview(readFile) {
  const id = ++requestId;
  const previousSource = source.value;
  clearPreview();
  status.textContent = readFile ? 'Reading file...' : 'Rendering...';

  try {
    if (readFile) {
      const contents = await readFile();
      if (id !== requestId) return;
      if (source.value === previousSource) {
        source.value = contents;
        saveSource();
      }
      status.textContent = 'Rendering...';
    }
    const diagram = await createSankeyDiagram(source.value, { minRowHeight: 96 });
    if (id !== requestId) return;

    showView(diagram);
    status.textContent = 'Diagram rendered.';
  } catch (error) {
    if (id !== requestId) return;
    status.textContent = `Could not preview diagram: ${error.message}`;
  }
}

source.addEventListener('input', saveSource);

editor.addEventListener('submit', (event) => {
  event.preventDefault();
  saveSource();
  updatePreview();
});

fileInput.addEventListener('change', () => {
  const [file] = fileInput.files;
  if (!file) return;
  fileInput.value = '';
  updatePreview(() => file.text());
});

restoreSource();
updatePreview();
