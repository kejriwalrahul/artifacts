import { createSankeyDiagram } from 'su-sankey';
import { createShareUrl, readSharedSource, shortenShareUrl } from './share.js';
import './style.css';

const editor = document.querySelector('#editor');
const themeToggle = document.querySelector('#theme-toggle');
const tabs = [...document.querySelectorAll('.workspace-tabs [role="tab"]')];
const [, diagramTab] = tabs;
const diagramPanel = document.querySelector('#diagram-panel');
const source = document.querySelector('#source');
const sourceState = document.querySelector('#source-state');
const clearSource = document.querySelector('#clear-source');
const sourceUrl = document.querySelector('#source-url');
const importUrl = document.querySelector('#import-url');
const saveShare = document.querySelector('#save-share');
const shareStatus = document.querySelector('#share-status');
const shareResult = document.querySelector('#share-result');
const shareLink = document.querySelector('#share-link');
const copyDirectShare = document.querySelector('#copy-direct-share');
const directShareLink = document.querySelector('#direct-share-link');
const collapseOptions = document.querySelector('#collapse-settings');
const collapseThreshold = document.querySelector('#collapse-threshold');
const minFlowToExpand = document.querySelector('#min-flow-to-expand');
const fileInput = document.querySelector('#file');
const status = document.querySelector('#status');
const preview = document.querySelector('#preview');
const viewport = document.querySelector('#diagram-viewport');
const frame = document.querySelector('#diagram');
const flowControls = document.querySelector('#flow-controls');
const flowTooltip = document.querySelector('#flow-tooltip');
const branchControls = document.querySelector('#branch-controls');
const zoomControls = document.querySelector('#zoom-controls');
const scaleLabel = document.querySelector('#scale-label');
const scaleSlider = document.querySelector('#diagram-scale');
const scaleValue = document.querySelector('#scale-value');

let previewUrl;
let requestId = 0;
let current;
let pendingDiagram;
let renderedDraft;
let zoom = 1;
let heightScale = 1;
let pinch;
let tooltipOwner;
let suppressTouchActivation = false;
const touchControls = window.matchMedia('(pointer: coarse)');
const storagePrefix = 'artifacts:su-sankey:';
// Drafts saved before the rename used this prefix; read them once as a fallback.
const legacyStoragePrefix = 'artifacts:sankey-plus:';
const sourceKey = 'source';
const collapseSettings = [collapseThreshold, minFlowToExpand];
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
let chosenTheme;

function applyTheme() {
  const dark = chosenTheme ? chosenTheme === 'dark' : systemTheme.matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeToggle.setAttribute('aria-checked', String(dark));
  if (current) updateArtwork(current.artworkStretch);
}

try {
  const savedTheme = localStorage.getItem(`${storagePrefix}theme`);
  if (savedTheme === 'dark' || savedTheme === 'light') chosenTheme = savedTheme;
} catch (error) {
  console.warn('Could not restore the Su-Sankey theme.', error);
}
applyTheme();
systemTheme.addEventListener('change', applyTheme);
themeToggle.addEventListener('click', () => {
  chosenTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  try {
    localStorage.setItem(`${storagePrefix}theme`, chosenTheme);
  } catch (error) {
    console.warn('Could not save the Su-Sankey theme.', error);
  }
});

function validateMinFlow() {
  const value = minFlowToExpand.valueAsNumber;
  minFlowToExpand.setCustomValidity(value > -1 && value < 0 ? 'Enter -1 or a percentage from 0 to 100.' : '');
}

function measureViewport() {
  const style = getComputedStyle(viewport);
  const px = (value) => Number.parseFloat(value) || 0;
  return {
    width: Math.max(1, Math.floor(viewport.clientWidth - px(style.paddingLeft) - px(style.paddingRight))),
    height: Math.max(1, Math.floor(viewport.clientHeight - px(style.paddingTop) - px(style.paddingBottom))),
  };
}

function updateSourceState() {
  const synced = renderedDraft !== undefined &&
    source.value === renderedDraft.contents &&
    collapseThreshold.valueAsNumber === renderedDraft.threshold &&
    minFlowToExpand.valueAsNumber === renderedDraft.minFlow;
  const label = synced ? 'Source and settings match the diagram' : 'Source or settings not rendered';
  sourceState.toggleAttribute('data-synced', synced);
  sourceState.setAttribute('aria-label', label);
  sourceState.title = label;
}

function saveDraft() {
  updateSourceState();
  try {
    localStorage.setItem(storagePrefix + sourceKey, source.value);
    for (const field of collapseSettings) {
      if (field.validity.valid) localStorage.setItem(storagePrefix + field.id, field.value);
    }
  } catch (error) {
    console.warn('Could not save the Su-Sankey draft in local storage.', error);
  }
}

function readStored(key) {
  return localStorage.getItem(storagePrefix + key) ?? localStorage.getItem(legacyStoragePrefix + key);
}

function restoreDraft() {
  try {
    const saved = readStored(sourceKey);
    if (saved !== null) source.value = saved;
    for (const field of collapseSettings) {
      const value = readStored(field.id);
      if (value === null) continue;
      field.value = value;
      validateMinFlow();
      if (!field.validity.valid) {
        console.warn(`Ignoring an invalid saved Su-Sankey setting: ${field.id}.`);
        field.value = field.defaultValue;
        validateMinFlow();
      }
    }
  } catch (error) {
    console.warn('Could not restore the Su-Sankey draft from local storage.', error);
  }
}

function updateArtwork(stretch) {
  const theme = document.documentElement.dataset.theme;
  if (current.artworkStretch === stretch && current.artworkTheme === theme) return;
  if (current.artworkTheme !== theme) {
    const labels = current.artwork.querySelector('.node-labels');
    const links = current.artwork.querySelector('.links');
    if (labels && links) {
      if (theme === 'dark') links.after(labels);
      else links.before(labels);
    }
  }
  // Counter-scale each label around its own center while its position follows the diagram.
  current.artworkStyle.textContent = [
    stretch === 1 ? '' :
      `.node-labels > * { transform-box: fill-box; transform-origin: center; transform: scaleY(${1 / stretch}); }`,
    theme === 'dark' ? `
      .links { stroke-opacity: 0.75; }
      .links > .link { mix-blend-mode: normal !important; }
      .node-labels { fill: #f5f5f5; }
      .node-labels > * {
        stroke: #141414;
        stroke-width: 3px;
        stroke-linejoin: round;
        paint-order: stroke;
      }` : '',
  ].join('\n');
  const svg = new XMLSerializer().serializeToString(current.artwork);
  const nextUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  preview.src = nextUrl;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = nextUrl;
  current.artworkStretch = stretch;
  current.artworkTheme = theme;
}

function updateScale() {
  hideFlowTooltip();
  const touch = touchControls.matches;
  const stretch = touch ? 1 : heightScale;
  const width = current.width * zoom;
  frame.style.width = `${width}px`;
  frame.style.height = `${width / current.aspectRatio * stretch}px`;
  updateArtwork(stretch);
  const scale = (touch ? zoom : heightScale).toFixed(2);
  scaleLabel.textContent = touch ? 'Zoom' : 'Height scale';
  scaleSlider.value = scale;
  scaleSlider.setAttribute('aria-valuetext', `${Number(scale)} times`);
  scaleValue.textContent = `${scale}\u00d7`;
}

function zoomAnchor(x, y) {
  const rect = frame.getBoundingClientRect();
  return { x: (x - rect.left) / rect.width, y: (y - rect.top) / rect.height };
}

function updateScaleAt(x, y, anchor = zoomAnchor(x, y)) {
  updateScale();
  const rect = frame.getBoundingClientRect();
  viewport.scrollBy(rect.left + rect.width * anchor.x - x, rect.top + rect.height * anchor.y - y);
  rememberScroll();
}

function updateScaleFromCenter() {
  if (!current) return;
  if (diagramPanel.hidden) {
    updateScale();
    return;
  }
  const rect = viewport.getBoundingClientRect();
  updateScaleAt(rect.left + viewport.clientWidth / 2, rect.top + viewport.clientHeight / 2);
}

scaleSlider.addEventListener('input', () => {
  if (touchControls.matches) zoom = scaleSlider.valueAsNumber;
  else heightScale = scaleSlider.valueAsNumber;
  updateScaleFromCenter();
});
touchControls.addEventListener('change', updateScaleFromCenter);

function pinchTouches(event) {
  // Touches may start on different node buttons, so targetTouches is not enough.
  return Array.from(event.touches).filter((touch) => viewport.contains(touch.target));
}

function pinchGeometry([first, second]) {
  return {
    x: (first.clientX + second.clientX) / 2,
    y: (first.clientY + second.clientY) / 2,
    distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
  };
}

viewport.addEventListener('touchstart', (event) => {
  const touches = pinchTouches(event);
  suppressTouchActivation = touches.length > 1;
  pinch = undefined;
  if (!suppressTouchActivation) return;
  if (event.cancelable) event.preventDefault();
  if (touches.length !== 2 || !current) return;
  const { x, y, distance } = pinchGeometry(touches);
  pinch = { distance: Math.max(1, distance), zoom, anchor: zoomAnchor(x, y) };
}, { passive: false });

viewport.addEventListener('touchmove', (event) => {
  if (!suppressTouchActivation) return;
  if (event.cancelable) event.preventDefault();
  const touches = pinchTouches(event);
  if (!pinch || touches.length !== 2) return;
  const { x, y, distance } = pinchGeometry(touches);
  zoom = Math.min(Number(scaleSlider.max), Math.max(Number(scaleSlider.min), pinch.zoom * distance / pinch.distance));
  updateScaleAt(x, y, pinch.anchor);
}, { passive: false });

viewport.addEventListener('touchend', (event) => {
  pinch = undefined;
  if (suppressTouchActivation && event.cancelable) event.preventDefault();
}, { passive: false });
viewport.addEventListener('touchcancel', () => { pinch = undefined; });
viewport.addEventListener('click', (event) => {
  if (suppressTouchActivation && (event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents)) {
    event.preventDefault();
    event.stopPropagation();
  }
}, { capture: true });

function hideFlowTooltip() {
  flowTooltip.hidden = true;
  tooltipOwner = undefined;
}

function positionFlowTooltip(x, y) {
  const { offsetWidth, offsetHeight } = flowTooltip;
  const left = Math.max(8, Math.min(x + 12, document.documentElement.clientWidth - offsetWidth - 8));
  const top = y + offsetHeight + 20 <= window.innerHeight ? y + 12 : Math.max(8, y - offsetHeight - 12);
  flowTooltip.style.left = `${left}px`;
  flowTooltip.style.top = `${top}px`;
}

function attachTooltip(element, text, { showOnClick = false } = {}) {
  function show(x, y) {
    tooltipOwner = element;
    flowTooltip.textContent = text;
    flowTooltip.hidden = false;
    positionFlowTooltip(x, y);
  }
  function hide() {
    if (tooltipOwner === element) hideFlowTooltip();
  }
  element.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') show(event.clientX, event.clientY);
  });
  element.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'touch' && tooltipOwner === element) positionFlowTooltip(event.clientX, event.clientY);
  });
  element.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch') hide();
  });
  if (showOnClick) element.addEventListener('click', (event) => show(event.clientX, event.clientY));
  element.addEventListener('focus', () => {
    if (!element.matches(':focus-visible')) return;
    const rect = element.getBoundingClientRect();
    const visible = viewport.getBoundingClientRect();
    show(
      (Math.max(visible.left, rect.left) + Math.min(visible.right, rect.right)) / 2,
      (Math.max(visible.top, rect.top) + Math.min(visible.bottom, rect.bottom)) / 2,
    );
  });
  element.addEventListener('blur', hide);
}

function showFlowControls(flows, viewBox) {
  flowControls.setAttribute('viewBox', viewBox);
  flowControls.replaceChildren(...flows.map(({ source, target, magnitude, path, strokeWidth }) => {
    const ribbon = document.createElementNS(flowControls.namespaceURI, 'path');
    const { from, c1, c2, to } = path;
    ribbon.setAttribute('d', `M${from.x},${from.y}C${c1.x},${c1.y} ${c2.x},${c2.y} ${to.x},${to.y}`);
    ribbon.setAttribute('stroke-width', String(strokeWidth));
    ribbon.setAttribute('tabindex', '0');
    ribbon.setAttribute('role', 'img');
    ribbon.setAttribute('aria-label', `From: ${source}; To: ${target}; Flow: ${magnitude}`);
    attachTooltip(ribbon, `From: ${source}\nTo: ${target}\nFlow: ${magnitude}`, { showOnClick: true });
    return ribbon;
  }));
}

document.addEventListener('pointerdown', (event) => {
  if (!tooltipOwner?.contains(event.target)) hideFlowTooltip();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') hideFlowTooltip();
});
window.addEventListener('scroll', hideFlowTooltip, { passive: true });

function showView(diagram, collapsed, activeId, focusId, { keepScroll = false } = {}) {
  viewport.hidden = false;
  zoomControls.hidden = false;
  viewport.classList.toggle('is-focused', focusId !== undefined);
  const size = measureViewport();
  const { svg, width, aspectRatio, controls, flows, viewBox } = focusId === undefined
    ? diagram.view(collapsed, size) : diagram.focus(focusId, size);
  const artwork = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  if (artwork.namespaceURI !== flowControls.namespaceURI || artwork.localName !== 'svg') {
    throw new Error('Mermaid did not return valid SVG artwork.');
  }
  // Stretch the image and the hit targets against the same viewBox.
  artwork.setAttribute('preserveAspectRatio', 'none');
  const artworkStyle = artwork.ownerDocument.createElementNS(artwork.namespaceURI, 'style');
  artwork.append(artworkStyle);
  current = { diagram, collapsed, focusId, size, width, aspectRatio, artwork, artworkStyle };
  pinch = undefined;
  updateScale();
  showFlowControls(flows, viewBox);

  function redraw(nextCollapsed, nextActive, nextFocus) {
    try {
      showView(diagram, nextCollapsed, nextActive, nextFocus);
      status.textContent = '';
    } catch (error) {
      status.textContent = `Could not redraw diagram: ${error.message}`;
    }
  }

  let focusTarget;
  branchControls.replaceChildren(...controls.map(({ id, collapsed: isCollapsed, focusOnly, bounds, inflow, outflow }) => {
    const button = document.createElement('button');
    button.type = 'button';
    for (const [property, value] of Object.entries(bounds)) {
      button.style[property] = `${value * 100}%`;
    }
    button.setAttribute('aria-controls', preview.id);
    button.dataset.nodeId = id;
    if (id === activeId) focusTarget = button;
    const totals = `Total inflow: ${inflow}\nTotal outflow: ${outflow}`;
    const action = id === focusId ? 'Reset focused view' : focusOnly ? 'Focus this flow' :
      `${isCollapsed ? 'Expand' : 'Collapse'} branch · Hold or Shift+Enter to focus`;
    button.setAttribute('aria-description', `${totals.replace('\n', '; ')}. ${action}`);
    attachTooltip(button, `${id}\n${totals}\n${action}`);

    if (id === focusId) {
      button.setAttribute('aria-current', 'true');
      button.setAttribute('aria-label', 'Reset focused view');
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
      held = !(event.pointerType === 'touch' && suppressTouchActivation)
        && event.timeStamp - press.start >= 500;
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
  if (focusTarget) {
    focusTarget.focus({ preventScroll: true });
    if (!keepScroll) focusTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  } else if (activeId !== undefined) {
    viewport.focus({ preventScroll: true });
  }
  if (!keepScroll) rememberScroll();
}

function redrawForSize() {
  if (!current || diagramPanel.hidden || viewport.hidden) return;
  const size = measureViewport();
  if (size.width === current.size.width && size.height === current.size.height) return;
  const anchor = scrollAnchor ?? readScrollAnchor();
  const active = branchControls.contains(document.activeElement)
    ? document.activeElement.dataset.nodeId : undefined;
  try {
    showView(current.diagram, current.collapsed, active, current.focusId, { keepScroll: true });
  } catch (error) {
    status.textContent = `Could not redraw diagram: ${error.message}`;
    return;
  }
  viewport.scrollTo(
    anchor.x * viewport.scrollWidth - viewport.clientWidth / 2,
    anchor.y * viewport.scrollHeight - viewport.clientHeight / 2,
  );
  rememberScroll();
}

// The point at the centre of the viewport, as a fraction of the diagram. It is recorded only
// while the viewport keeps its size, so the browser's own scroll clamping during a resize does
// not move it.
let scrollAnchor;
let anchoredClient;
function readScrollAnchor() {
  return {
    x: (viewport.scrollLeft + viewport.clientWidth / 2) / viewport.scrollWidth,
    y: (viewport.scrollTop + viewport.clientHeight / 2) / viewport.scrollHeight,
  };
}
function rememberScroll() {
  scrollAnchor = readScrollAnchor();
  anchoredClient = `${viewport.clientWidth}x${viewport.clientHeight}`;
}
viewport.addEventListener('scroll', () => {
  hideFlowTooltip();
  if (anchoredClient === `${viewport.clientWidth}x${viewport.clientHeight}`) rememberScroll();
}, { passive: true });

let resizeTimer;
function scheduleResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(redrawForSize, 120);
}
new ResizeObserver(scheduleResize).observe(viewport);
window.addEventListener('resize', scheduleResize);
screen.orientation?.addEventListener('change', scheduleResize);

function clearPreview() {
  hideFlowTooltip();
  flowControls.replaceChildren();
  pendingDiagram = undefined;
  renderedDraft = undefined;
  updateSourceState();
  current = undefined;
  zoom = 1;
  heightScale = 1;
  pinch = undefined;
  scrollAnchor = undefined;
  anchoredClient = undefined;
  viewport.scrollTo(0, 0);
  viewport.hidden = true;
  zoomControls.hidden = true;
  viewport.classList.remove('is-focused');
  preview.removeAttribute('src');
  branchControls.replaceChildren();
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  }
}

function showPendingDiagram() {
  if (diagramPanel.hidden || !pendingDiagram) return;
  const { diagram, draft } = pendingDiagram;
  pendingDiagram = undefined;
  try {
    showView(diagram, diagram.initialCollapsed());
    renderedDraft = draft;
    updateSourceState();
  } catch (error) {
    clearPreview();
    status.textContent = `Could not preview diagram: ${error.message}`;
  }
}

function selectTab(tab, { focus = false } = {}) {
  hideFlowTooltip();
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
  }
  if (focus) tab.focus();
  if (tab === diagramTab) {
    if (pendingDiagram) showPendingDiagram();
    else redrawForSize();
  }
}

for (const [index, tab] of tabs.entries()) {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    const next = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(tabs[next], { focus: true });
  });
}

async function updatePreview({ readSource, loadingMessage, openDiagram = false, saveImportedDraft = true } = {}) {
  if (!collapseSettings.every((field) => field.reportValidity())) return;
  const threshold = collapseThreshold.valueAsNumber;
  const minFlow = minFlowToExpand.valueAsNumber;
  const id = ++requestId;
  const previousSource = source.value;
  status.textContent = loadingMessage ?? 'Rendering...';

  try {
    const contents = readSource ? await readSource() : previousSource;
    if (readSource) {
      if (id !== requestId) return;
      if (source.value !== previousSource) {
        status.textContent = 'Source changed while importing. Your edits were kept.';
        return;
      }
      status.textContent = 'Rendering...';
    }
    const diagram = await createSankeyDiagram(contents, {
      minRowHeight: 144, minColumnWidth: 160, nodePadding: 56,
      collapseThreshold: threshold, minFlowToExpand: minFlow,
    });
    if (id !== requestId) return;
    if (readSource) {
      if (source.value !== previousSource) {
        status.textContent = 'Source changed while importing. Your edits were kept.';
        return;
      }
      source.value = contents;
      if (saveImportedDraft) saveDraft();
    }

    clearPreview();
    const draft = { contents, threshold, minFlow };
    pendingDiagram = { diagram, draft };
    // The source parsed and laid out, so it matches even while the Diagram tab is hidden.
    renderedDraft = draft;
    updateSourceState();
    status.textContent = '';
    if (openDiagram && diagramPanel.hidden) selectTab(diagramTab, { focus: true });
    else showPendingDiagram();
  } catch (error) {
    if (id !== requestId) return;
    status.textContent = `Could not preview diagram: ${error.message}`;
  }
}

source.addEventListener('input', saveDraft);
clearSource.addEventListener('click', () => {
  ++requestId;
  source.value = '';
  saveDraft();
  clearPreview();
  status.textContent = '';
  source.focus();
});
collapseThreshold.addEventListener('input', saveDraft);
minFlowToExpand.addEventListener('input', () => {
  validateMinFlow();
  saveDraft();
});

editor.addEventListener('submit', (event) => {
  event.preventDefault();
  saveDraft();
  updatePreview({ openDiagram: true });
});

editor.addEventListener('invalid', (event) => {
  if (collapseSettings.includes(event.target)) collapseOptions.open = true;
}, { capture: true });

document.querySelector('#open-file').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const [file] = fileInput.files;
  if (!file) return;
  fileInput.value = '';
  updatePreview({ readSource: () => file.text(), loadingMessage: 'Reading file...', openDiagram: true });
});

async function fetchSource(url) {
  let response;
  try {
    response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('The link took too long to respond.', { cause: error });
    throw new Error('Could not fetch the link. Use a public raw URL that allows cross-origin requests.', { cause: error });
  }
  if (!response.ok) throw new Error(`The link returned HTTP ${response.status}.`);
  return response.text();
}

function parseUrl(value) {
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

importUrl.addEventListener('click', () => {
  const url = parseUrl(sourceUrl.value.trim());
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    status.textContent = 'Enter a public HTTP or HTTPS URL without credentials.';
    sourceUrl.focus();
    return;
  }
  updatePreview({ readSource: () => fetchSource(url), loadingMessage: 'Importing link...', openDiagram: true });
});
sourceUrl.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  importUrl.click();
});

saveShare.addEventListener('click', async () => {
  const contents = source.value;
  shareResult.hidden = true;
  directShareLink.hidden = true;
  if (!contents.trim()) {
    shareStatus.textContent = 'Enter a Sankey diagram before saving.';
    return;
  }
  saveShare.disabled = true;
  shareStatus.textContent = 'Creating a share link…';
  try {
    if (renderedDraft?.contents !== contents) await createSankeyDiagram(contents);
    if (source.value !== contents) {
      shareStatus.textContent = 'The source changed. Create a new link to share the current version.';
      return;
    }
    const fullUrl = await createShareUrl(location.href, contents);
    let message = 'Short link ready. da.gd may ask recipients to confirm before opening it.';
    copyDirectShare.hidden = true;
    try {
      shareLink.value = await shortenShareUrl(fullUrl);
      copyDirectShare.value = fullUrl;
      copyDirectShare.hidden = false;
    } catch (error) {
      console.warn('Could not shorten the Su-Sankey URL.', error);
      shareLink.value = fullUrl;
      message = 'Could not shorten the link. Copy the full Su-Sankey link instead.';
    }
    shareResult.hidden = false;
    shareStatus.textContent = source.value === contents ? message : `${message} Later edits are not included.`;
  } catch (error) {
    shareStatus.textContent = `Could not create the share link: ${error.message}`;
  } finally {
    saveShare.disabled = false;
  }
});

async function copyShareLink(link) {
  try {
    await navigator.clipboard.writeText(link);
    shareStatus.textContent = 'Share link copied.';
  } catch {
    const selection = link === shareLink.value ? shareLink : directShareLink;
    selection.value = link;
    selection.hidden = false;
    selection.focus();
    selection.select();
    shareStatus.textContent = 'Could not copy automatically. Copy the selected link.';
  }
}

document.querySelector('#copy-share').addEventListener('click', () => copyShareLink(shareLink.value));
copyDirectShare.addEventListener('click', () => copyShareLink(copyDirectShare.value));

document.querySelector('#open-help').addEventListener('click', () => {
  document.querySelector('#help-dialog').showModal();
});

function openSharedDiagram() {
  const { hash } = location;
  if (!hash.startsWith('#su=')) return false;
  updatePreview({
    readSource: () => readSharedSource(hash),
    loadingMessage: 'Opening shared diagram…',
    openDiagram: true,
    saveImportedDraft: false,
  });
  return true;
}

window.addEventListener('hashchange', openSharedDiagram);
restoreDraft();
updateSourceState();
if (!openSharedDiagram() && source.value.trim()) updatePreview();
