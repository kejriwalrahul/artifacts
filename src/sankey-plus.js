import sankey from '@mermaid-js/diagram-sankey';
import { createMermaid } from 'mermaid';
import { createVisibility } from './visibility.js';
import { optimizeNodeOrder } from './node-order.js';
import { focusModel } from './focus.js';

const mermaid = createMermaid();
mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  suppressErrorRendering: true,
  sankey: { nodeWidth: 32, nodePadding: 36 },
});

let renderId = 0;
const viewRequests = new Map();
const ready = mermaid.registerExternalDiagrams([{
  ...sankey,
  layout(model, context) {
    const request = viewRequests.get(context.rootId);
    if (!request) return sankey.layout(model, context);
    request.layout = layoutView(model, context, request);
    return request.layout;
  },
}], { replace: true });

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
  await ready;
  const { svg } = await mermaid.render(`sankey-plus-${++renderId}`, getDefinition(source));
  return svg;
}

function measureGrid(nodes) {
  const columns = new Map();
  let maxRows = 0;
  for (const { layer } of nodes) {
    const rows = (columns.get(layer) ?? 0) + 1;
    columns.set(layer, rows);
    maxRows = Math.max(maxRows, rows);
  }
  return { rows: maxRows, columns: columns.size };
}

function layoutView(model, context, { visibility, collapsed, full, minRowHeight, focused }) {
  if (focused) model = focused.model;
  const visibleModel = visibility ? {
    ...model,
    nodes: model.nodes.filter(({ ast }) => visibility.nodeIds.has(ast)),
    links: model.links.filter(({ ast }) => visibility.linkIds.has(ast)),
  } : model;

  let layout = sankey.layout(visibleModel, context);
  const { rows, columns } = measureGrid(layout.nodes);
  const height = Math.max(
    rows * minRowHeight,
    full ? Math.ceil(full.height * rows / full.rows) : layout.height,
  );
  const width = full ? Math.ceil(full.width * Math.min(columns / full.columns, 1)) : layout.width;
  const layoutContext = {
    ...context,
    config: {
      ...context.config,
      sankey: {
        ...context.config.sankey,
        width,
        height,
        ...(full && { nodeColors: full.nodeColors }),
      },
    },
  };
  if (full || height !== layout.height) {
    layout = sankey.layout(visibleModel, layoutContext);
  }
  const orderedContext = full ? layoutContext : {
    ...layoutContext,
    config: {
      ...layoutContext.config,
      sankey: {
        ...layoutContext.config.sankey,
        nodeColors: Object.fromEntries(layout.nodes.map(({ id, fill }) => [id, fill])),
      },
    },
  };
  layout = optimizeNodeOrder(visibleModel, layout, (ordered) => sankey.layout(ordered, orderedContext));

  if (!collapsed?.size && !focused) return layout;
  // A collapsed root can have no visible links and would otherwise draw at zero height.
  const half = rows === 1 ? 8 : Math.max(1, Math.min(layout.padding, 16)) / 2;
  const { bounds } = layout;
  let top = bounds.y;
  let bottom = bounds.y + bounds.height;
  const nodes = layout.nodes.map((node) => {
    if ((!collapsed?.has(node.id) && !focused) || node.y1 > node.y0) return node;
    const y0 = node.y0 - half;
    const y1 = node.y1 + half;
    top = Math.min(top, y0);
    bottom = Math.max(bottom, y1);
    return { ...node, y0, y1 };
  });
  const resized = { ...layout, nodes, bounds: { ...bounds, y: top, height: bottom - top } };
  return focused ? truncateStubs(resized, focused.stubs) : resized;
}

function truncateStubs(layout, stubs) {
  if (!stubs.size) return layout;
  const links = layout.links.map((link) => {
    const { from, to } = link.path;
    const length = Math.min(40, (to.x - from.x) / 3);
    if (stubs.has(layout.nodes[link.source].id)) {
      const start = { x: to.x - length, y: to.y };
      return { ...link, path: { from: start, c1: start, c2: to, to }, sourceFill: link.targetFill };
    }
    if (stubs.has(layout.nodes[link.target].id)) {
      const end = { x: from.x + length, y: from.y };
      return { ...link, path: { from, c1: from, c2: end, to: end }, targetFill: link.sourceFill };
    }
    return link;
  });
  const nodes = layout.nodes.filter(({ id }) => !stubs.has(id));
  let left = Infinity;
  let right = -Infinity;
  for (const { x0, x1, label } of nodes) {
    left = Math.min(left, x0, label.box.x - 2);
    right = Math.max(right, x1, label.box.x + label.box.width + 2);
  }
  for (const { path } of links) {
    left = Math.min(left, path.from.x);
    right = Math.max(right, path.to.x);
  }
  return { ...layout, nodes, links, bounds: { ...layout.bounds, x: left, width: right - left } };
}

function drawView(definition, options) {
  const id = `sankey-plus-${++renderId}`;
  const request = { ...options, layout: undefined };
  viewRequests.set(id, request);
  try {
    const { svg, width, height } = mermaid.renderSync(definition, { id });
    const layout = request.layout;
    if (!layout || ![width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
      throw new Error('Mermaid did not return valid diagram bounds.');
    }
    return { svg, width, height, layout };
  } finally {
    viewRequests.delete(id);
  }
}

function formatView({ svg, width, height, layout }, controls) {
  const { x, y } = layout.bounds;
  const nodes = new Map(layout.nodes.map((node) => [node.id, node]));
  return {
    svg,
    width,
    aspectRatio: width / height,
    controls: controls.map((control) => {
      const node = nodes.get(control.id);
      if (!node) throw new Error(`Mermaid did not render the node "${control.id}".`);
      return {
        ...control,
        bounds: {
          left: (node.x0 - x) / width,
          top: (node.y0 - y) / height,
          width: (node.x1 - node.x0) / width,
          height: (node.y1 - node.y0) / height,
        },
      };
    }),
  };
}

/**
 * Prepare a Sankey diagram for repeated collapse/expand and layout.
 * @param {string} source
 * @param {{ minRowHeight?: number }} [options] Minimum layout height per row in the tallest column.
 * @returns {Promise<{ view(collapsed?: ReadonlySet<string>): SankeyView, focus(id: string): SankeyView }>}
 */
export async function createSankeyDiagram(source, { minRowHeight = 0 } = {}) {
  if (!Number.isFinite(minRowHeight) || minRowHeight < 0) {
    throw new Error('minRowHeight must be a finite, non-negative number.');
  }
  const definition = getDefinition(source);
  await ready;
  const { parse } = await mermaid.prepare(definition);
  const visibility = createVisibility(parse.model);
  const expanded = drawView(definition, { minRowHeight });
  const { layout } = expanded;
  const full = {
    ...measureGrid(layout.nodes),
    width: layout.width,
    height: layout.height,
    nodeColors: Object.fromEntries(layout.nodes.map(({ id, fill }) => [id, fill])),
  };

  return {
    view(collapsed = new Set()) {
      const visible = visibility(collapsed);
      const view = visible.linkIds.size === layout.links.length ? expanded :
        drawView(definition, { visibility: visible, collapsed, full, minRowHeight });
      const branches = new Map(visible.controls.map((node) => [node.id, node]));
      return formatView(view, view.layout.nodes.map(({ id }) =>
        branches.get(id) ?? { id, collapsed: false, focusOnly: true }));
    },
    focus(id) {
      const focused = focusModel(parse.model, id);
      const view = drawView(definition, { focused, full, minRowHeight });
      return formatView(view, focused.model.nodes
        .filter((node) => !focused.stubs.has(node.id))
        .map((node) => ({ id: node.id, collapsed: false, focusOnly: true })));
    },
  };
}

/**
 * @typedef {{ svg: string, width: number, aspectRatio: number,
 *   controls: { id: string, collapsed: boolean, focusOnly?: boolean,
 *     bounds: { left: number, top: number, width: number, height: number } }[] }} SankeyView
 */
