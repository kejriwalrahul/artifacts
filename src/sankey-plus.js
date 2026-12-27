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
  return renderDefinition(getDefinition(source));
}

async function renderDefinition(definition, options) {
  const { svg } = await mermaid.render(`sankey-plus-${++renderId}`, definition, options);
  return svg;
}

function parseSvg(svg) {
  const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = document.documentElement;
  if (root.namespaceURI !== 'http://www.w3.org/2000/svg' || root.localName !== 'svg' ||
      document.querySelector('parsererror')) {
    throw new Error('Mermaid did not return a valid SVG diagram.');
  }
  return root;
}

const nodeSelector = 'g.nodes > g[data-id]';
const translationPattern = /^translate\(([^,\s]+)[,\s]+([^,\s]+)\)$/;

function getNodes(root) {
  return Array.from(root.querySelectorAll(nodeSelector), (element) => {
    const translation = translationPattern.exec(element.getAttribute('transform'));
    const rect = element.querySelector('rect');
    const x = Number(translation?.[1]);
    const y = Number(translation?.[2]);
    const width = Number(rect?.getAttribute('width') ?? NaN);
    const height = Number(rect?.getAttribute('height') ?? NaN);
    if (![x, y, width, height].every(Number.isFinite)) {
      throw new Error('Mermaid did not return valid node bounds.');
    }
    return { ast: element.getAttribute('data-id'), x, y, width, height };
  });
}

function countStackedRows(nodes) {
  const columns = new Map();
  let maxRows = 0;
  for (const { x } of nodes) {
    const rows = (columns.get(x) ?? 0) + 1;
    columns.set(x, rows);
    maxRows = Math.max(maxRows, rows);
  }
  return maxRows;
}

/**
 * Prepare a Sankey diagram once for repeated collapse/expand in a browser.
 * @param {string} source
 * @param {{ minRowHeight?: number }} [options] Minimum layout height per row in the tallest column.
 * @returns {Promise<{ view(collapsed?: ReadonlySet<string>): {
 *   svg: string, width: number, aspectRatio: number, controls: { id: string, collapsed: boolean,
 *     bounds: { left: number, top: number, width: number, height: number } }[]
 * } }>}
 */
export async function createSankeyDiagram(source, { minRowHeight = 0 } = {}) {
  if (!Number.isFinite(minRowHeight) || minRowHeight < 0) {
    throw new Error('minRowHeight must be a finite, non-negative number.');
  }
  const definition = getDefinition(source);
  const { parse, config } = await mermaid.prepare(definition);
  const visibility = createVisibility(parse.model);
  let svg = await renderDefinition(definition);
  let root = parseSvg(svg);
  let nodes = getNodes(root);
  // Use Mermaid's columns so sizing respects its alignment and layout.
  const minHeight = countStackedRows(nodes) * minRowHeight;
  if (minHeight > config.sankey.height) {
    svg = await renderDefinition(definition, { config: { sankey: { height: minHeight } } });
    root = parseSvg(svg);
    nodes = getNodes(root);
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
  for (const node of nodes) {
    bounds.set(ids.get(node.ast), {
      left: (node.x - x) / width,
      top: (node.y - y) / height,
      width: node.width / width,
      height: node.height / height,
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
        removeHidden(filtered, `${nodeSelector}, g.node-labels > text[data-id]`, nodeIds);
        removeHidden(filtered, 'g.links > g[data-id]', linkIds);
        visibleSvg = serializer.serializeToString(filtered);
      }
      return {
        svg: visibleSvg,
        width,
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
