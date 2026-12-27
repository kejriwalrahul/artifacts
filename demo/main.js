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

function showView(diagram, collapsed = new Set(), activeId, focusId) {
  const { svg, width, aspectRatio, controls } = focusId === undefined
    ? diagram.view(collapsed) : diagram.focus(focusId);
  const nextUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  preview.src = nextUrl;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = nextUrl;
  frame.style.width = `${width}px`;
  frame.style.aspectRatio = String(aspectRatio);
  viewport.classList.toggle('is-focused', focusId !== undefined);
  viewport.hidden = false;

  function redraw(nextCollapsed, nextActive, nextFocus) {
    try {
      showView(diagram, nextCollapsed, nextActive, nextFocus);
      status.textContent = nextFocus === undefined
        ? 'Diagram rendered.' : `Focused on ${nextFocus}. Select the × below this node to reset. Short ribbons show omitted inflows and outflows.`;
    } catch (error) {
      status.textContent = `Could not redraw diagram: ${error.message}`;
    }
  }

  let focusTarget;
  branchControls.replaceChildren(...controls.map(({ id, collapsed: isCollapsed, focusOnly, bounds }) => {
    const button = document.createElement('button');
    button.type = 'button';
    for (const [property, value] of Object.entries(bounds)) {
      button.style[property] = `${value * 100}%`;
    }
    button.setAttribute('aria-controls', preview.id);
    if (id === activeId) focusTarget = button;

    if (id === focusId) {
      button.setAttribute('aria-current', 'true');
      button.setAttribute('aria-label', 'Reset focused view');
      button.title = 'Reset focused view';
      const icon = document.createElement('span');
      icon.className = 'focus-reset-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '×';
      button.append(icon);
      button.addEventListener('click', () => redraw(collapsed, id));
      return button;
    }

    if (!focusOnly) button.setAttribute('aria-expanded', String(!isCollapsed));
    const label = `${focusOnly ? 'Focus' : isCollapsed ? 'Expand' : 'Collapse'} ${id}`;
    button.setAttribute('aria-label', label);
    button.title = `${label} · Hold or Shift+Enter to focus`;
    let press;
    button.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, start: event.timeStamp };
    });
    button.addEventListener('pointermove', (event) => {
      if (press?.pointerId === event.pointerId && Math.hypot(press.x - event.clientX, press.y - event.clientY) > 10) {
        press = undefined;
      }
    });
    for (const type of ['pointercancel', 'pointerleave']) {
      button.addEventListener(type, (event) => {
        if (press?.pointerId === event.pointerId) press = undefined;
      });
    }
    let held = false;
    button.addEventListener('pointerup', (event) => {
      if (press?.pointerId !== event.pointerId) return;
      held = event.timeStamp - press.start >= 500;
      press = undefined;
      if (held) redraw(collapsed, id, id);
    });
    button.addEventListener('contextmenu', (event) => { if (press) event.preventDefault(); });
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !event.shiftKey) return;
      event.preventDefault();
      if (!event.repeat) redraw(collapsed, id, id);
    });
    button.addEventListener('click', (event) => {
      if (event.detail > 0 && held) {
        held = false;
        return;
      }
      if (focusOnly) {
        redraw(collapsed, id, id);
        return;
      }
      const next = new Set(collapsed);
      if (isCollapsed) next.delete(id);
      else next.add(id);
      redraw(next, id);
    });
    return button;
  }));
  hint.hidden = controls.length === 0;
  if (focusTarget) {
    focusTarget.focus({ preventScroll: true });
    focusTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  } else if (activeId !== undefined) {
    viewport.focus();
  }
}

function clearPreview() {
  viewport.scrollTo(0, 0);
  viewport.hidden = true;
  viewport.classList.remove('is-focused');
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
