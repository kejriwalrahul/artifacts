import { createMermaid } from 'mermaid';
import { createVisibility } from './visibility.js';

const mermaid = createMermaid();
mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  suppressErrorRendering: true,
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
 *   svg: string, controls: { id: string, collapsed: boolean }[]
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

  return {
    view(collapsed = new Set()) {
      const { nodeIds, linkIds, controls } = visibility(collapsed);
      if (collapsed.size === 0) return { svg, controls };

      const filtered = root.cloneNode(true);
      removeHidden(filtered, 'g.nodes > g[data-id], g.node-labels > text[data-id]', nodeIds);
      removeHidden(filtered, 'g.links > g[data-id]', linkIds);
      return { svg: serializer.serializeToString(filtered), controls };
    },
  };
}

function removeHidden(svg, selector, visibleIds) {
  for (const element of svg.querySelectorAll(selector)) {
    if (!visibleIds.has(element.getAttribute('data-id'))) element.remove();
  }
}
