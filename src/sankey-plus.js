import { createMermaid } from 'mermaid';
import { createVisibility } from './visibility.js';

const mermaid = createMermaid();
mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  suppressErrorRendering: true,
  sankey: { nodeWidth: 32 },
});

let renderId = 0;

function getDefinition(source) {
  const definition = source.trim();
  if (!definition) {
    throw new Error('Enter a Mermaid Sankey diagram.');
  }
  if (!/^sankey(?:-beta)?[ \t]*\r?\n/.test(definition)) {
    throw new Error('Start the diagram with sankey-beta or sankey on its own line.');
  }
  return definition;
}

/**
 * Render Mermaid Sankey source to an SVG string in a browser.
 * @param {string} source
 * @returns {Promise<string>}
 */
export async function renderSankey(source) {
  const { svg } = await mermaid.render(`sankey-plus-${++renderId}`, getDefinition(source));
  return svg;
}

/**
 * Prepare a Sankey diagram once for repeated collapse/expand in a browser.
 * @param {string} source
 * @returns {Promise<{ view(collapsed?: ReadonlySet<string>): {
 *   svg: string, aspectRatio: number, controls: { id: string, collapsed: boolean,
 *     bounds: { left: number, top: number, width: number, height: number } }[]
 * } }>}
 */
export async function createSankeyDiagram(source) {
  const definition = getDefinition(source);
  const { parse } = await mermaid.prepare(definition);
  const visibility = createVisibility(parse.model);
  const svg = await renderSankey(definition);
  const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = document.documentElement;
  if (root.namespaceURI !== 'http://www.w3.org/2000/svg' || root.localName !== 'svg' ||
      document.querySelector('parsererror')) {
    throw new Error('Mermaid did not return a valid SVG diagram.');
  }
  const serializer = new XMLSerializer();
  const [x, y, width, height] = root.getAttribute('viewBox')?.trim().split(/\s+/).map(Number) ?? [];
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
    throw new Error('Mermaid did not return valid diagram bounds.');
  }
  const aspectRatio = width / height;
  const ids = new Map(parse.model.nodes.map(({ id, ast }) => [ast, id]));
  const bounds = new Map();
  // SVG coordinates keep the controls aligned with Mermaid's layout as the image scales.
  for (const node of root.querySelectorAll('g.nodes > g[data-id]')) {
    const rect = node.querySelector('rect');
    const translation = /^translate\(([^,\s]+)[,\s]+([^,\s]+)\)$/.exec(node.getAttribute('transform'));
    const left = Number(translation?.[1]);
    const top = Number(translation?.[2]);
    const nodeWidth = Number(rect?.getAttribute('width') ?? NaN);
    const nodeHeight = Number(rect?.getAttribute('height') ?? NaN);
    if (![left, top, nodeWidth, nodeHeight].every(Number.isFinite)) {
      throw new Error('Mermaid did not return valid node bounds.');
    }
    bounds.set(ids.get(node.getAttribute('data-id')), {
      left: (left - x) / width,
      top: (top - y) / height,
      width: nodeWidth / width,
      height: nodeHeight / height,
    });
  }
  for (const { id } of visibility(new Set()).controls) {
    if (!bounds.has(id)) throw new Error(`Mermaid did not render the node "${id}".`);
  }

  return {
    view(collapsed = new Set()) {
      const { nodeIds, linkIds, controls } = visibility(collapsed);
      let visibleSvg = svg;
      if (collapsed.size > 0) {
        const filtered = root.cloneNode(true);
        removeHidden(filtered, 'g.nodes > g[data-id], g.node-labels > text[data-id]', nodeIds);
        removeHidden(filtered, 'g.links > g[data-id]', linkIds);
        visibleSvg = serializer.serializeToString(filtered);
      }
      return {
        svg: visibleSvg,
        aspectRatio,
        controls: controls.map((control) => ({ ...control, bounds: { ...bounds.get(control.id) } })),
      };
    },
  };
}

function removeHidden(svg, selector, visibleIds) {
  for (const element of svg.querySelectorAll(selector)) {
    if (!visibleIds.has(element.getAttribute('data-id'))) element.remove();
  }
}
