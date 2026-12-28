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
    request.modelLinks = (request.visible?.model ?? model).links;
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
  const { svg } = await mermaid.render(`su-sankey-${++renderId}`, getDefinition(source));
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

function layoutView(model, context, {
  visible, collapsed, full, minRowHeight, minColumnWidth = 0, nodePadding, size,
}) {
  const visibleModel = visible?.model ?? model;
  if (nodePadding !== undefined) {
    context = { ...context, config: { ...context.config, sankey: { ...context.config.sankey, nodePadding } } };
  }

  let layout = sankey.layout(visibleModel, context);
  const { rows, columns } = measureGrid(layout.nodes);
  const height = Math.max(
    rows * minRowHeight,
    full ? Math.ceil(full.height * rows / full.rows) : size?.height ?? layout.height,
  );
  const width = Math.max(
    columns * minColumnWidth,
    size?.width ?? (full ? Math.ceil(full.width * Math.min(columns / full.columns, 1)) : layout.width),
  );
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
  if (full || height !== layout.height || width !== layout.width) {
    layout = sankey.layout(visibleModel, layoutContext);
  }
  if (size) {
    // Labels and ribbon strokes can overhang the layout box; shrink it so the SVG fits exactly,
    // unless a minimum row height or column width already requires scrolling.
    const sankeyConfig = layoutContext.config.sankey;
    const excessWidth = width === size.width ? Math.ceil(layout.bounds.width) - width : 0;
    const excessHeight = height === size.height ? Math.ceil(layout.bounds.height) - height : 0;
    if (excessWidth > 0 || excessHeight > 0) {
      sankeyConfig.width = Math.max(1, width - Math.max(0, excessWidth));
      sankeyConfig.height = Math.max(1, height - Math.max(0, excessHeight));
      layout = sankey.layout(visibleModel, layoutContext);
    }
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

  if (!visible) return layout;
  // Zero-valued nodes still need a usable click target.
  const half = rows === 1 ? 8 : Math.max(1, Math.min(layout.padding, 16)) / 2;
  const { bounds } = layout;
  let top = bounds.y;
  let bottom = bounds.y + bounds.height;
  const nodes = layout.nodes.map((node) => {
    if ((collapsed && !collapsed.has(node.id)) || visible.stubs.has(node.id) || node.y1 > node.y0) return node;
    const y0 = node.y0 - half;
    const y1 = node.y1 + half;
    top = Math.min(top, y0);
    bottom = Math.max(bottom, y1);
    return { ...node, y0, y1 };
  });
  const resized = { ...layout, nodes, bounds: { ...bounds, y: top, height: bottom - top } };
  return truncateStubs(resized, visible.stubs);
}

function truncateStubs(layout, stubs) {
  if (!stubs.size) return layout;
  const links = layout.links.map((link) => {
    const { from, to } = link.path;
    const length = Math.max(1, Math.min(40, (to.x - from.x) / 3));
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
  const id = `su-sankey-${++renderId}`;
  const request = { ...options, layout: undefined };
  viewRequests.set(id, request);
  try {
    const { svg, width, height } = mermaid.renderSync(definition, { id });
    const layout = request.layout;
    if (!layout || ![width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
      throw new Error('Mermaid did not return valid diagram bounds.');
    }
    return { svg, width, height, layout, modelLinks: request.modelLinks };
  } finally {
    viewRequests.delete(id);
  }
}

function formatView({ svg, width, height, layout, modelLinks }, controls, totals) {
  const { x, y } = layout.bounds;
  const nodes = new Map(layout.nodes.map((node) => [node.id, node]));
  return {
    svg,
    width,
    aspectRatio: width / height,
    viewBox: `${x} ${y} ${width} ${height}`,
    flows: layout.links.map(({ index, path, strokeWidth }) => {
      const link = modelLinks[index].originalLink ?? modelLinks[index];
      return { source: link.source, target: link.target, magnitude: link.flow, path, strokeWidth };
    }),
    controls: controls.map((control) => {
      const node = nodes.get(control.id);
      if (!node) throw new Error(`Mermaid did not render the node "${control.id}".`);
      return {
        ...control,
        ...totals.get(control.id),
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
 * @param {{ minRowHeight?: number, minColumnWidth?: number, nodePadding?: number, collapseThreshold?: number,
 *   minFlowToExpand?: number }} [options] Layout minimums and initial collapse thresholds.
 *   The flow threshold is a percentage of total root outflow. Use -1 to disable either check.
 * @returns {Promise<{ initialCollapsed(): Set<string>,
 *   view(collapsed?: ReadonlySet<string>, size?: SankeySize): SankeyView,
 *   focus(id: string, size?: SankeySize): SankeyView }>}
 */
export async function createSankeyDiagram(source, {
  minRowHeight = 0, minColumnWidth = 0, nodePadding, collapseThreshold = 8, minFlowToExpand = -1,
} = {}) {
  for (const [name, value] of Object.entries({ minRowHeight, minColumnWidth })) {
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`${name} must be a finite, non-negative number.`);
    }
    if (nodePadding !== undefined && (!Number.isFinite(nodePadding) || nodePadding < 0)) {
      throw new Error('nodePadding must be a finite, non-negative number.');
    }
  }
  if (!Number.isSafeInteger(collapseThreshold) || collapseThreshold < -1) {
    throw new Error('collapseThreshold must be -1 or a non-negative safe integer.');
  }
  if (minFlowToExpand !== -1 && (!Number.isFinite(minFlowToExpand) || minFlowToExpand < 0 || minFlowToExpand > 100)) {
    throw new Error('minFlowToExpand must be -1 or a percentage between 0 and 100.');
  }
  const definition = getDefinition(source);
  await ready;
  const { parse } = await mermaid.prepare(definition);
  const totals = new Map(parse.model.nodes.map(({ id }) => [id, { inflow: 0, outflow: 0 }]));
  for (const { source, target, flow } of parse.model.links) {
    totals.get(source).outflow += flow;
    totals.get(target).inflow += flow;
  }
  const visibility = createVisibility(parse.model, collapseThreshold, minFlowToExpand);
  const options = { minRowHeight, minColumnWidth, nodePadding };
  let cached;
  // Collapsed and focused views reuse the full diagram's colors and scale for the same size.
  function base(size) {
    const requested = size && { width: Math.floor(size.width), height: Math.floor(size.height) };
    if (requested && !(requested.width > 0 && requested.height > 0)) {
      throw new Error('size must have a positive width and height.');
    }
    const key = requested ? `${requested.width}x${requested.height}` : '';
    if (cached?.key === key) return cached;
    const expanded = drawView(definition, { ...options, size: requested });
    const { layout } = expanded;
    cached = {
      key,
      size: requested,
      expanded,
      full: {
        ...measureGrid(layout.nodes),
        width: layout.width,
        height: layout.height,
        nodeColors: Object.fromEntries(layout.nodes.map(({ id, fill }) => [id, fill])),
      },
    };
    return cached;
  }
  base();

  return {
    initialCollapsed: visibility.initialCollapsed,
    view(collapsed = visibility.initialCollapsed(), size) {
      const { expanded, full, size: requested } = base(size);
      const visible = visibility.view(collapsed);
      const view = visible.stubs.size === 0 ? expanded :
        drawView(definition, { ...options, visible, collapsed, full, size: requested });
      const branches = new Map(visible.controls.map((node) => [node.id, node]));
      return formatView(view, view.layout.nodes.map(({ id }) =>
        branches.get(id) ?? { id, collapsed: false, focusOnly: true }), totals);
    },
    focus(id, size) {
      const { full, size: requested } = base(size);
      const focused = focusModel(parse.model, id);
      const view = drawView(definition, { ...options, visible: focused, full, size: requested });
      return formatView(view, focused.model.nodes
        .filter((node) => !focused.stubs.has(node.id))
        .map((node) => ({ id: node.id, collapsed: false, focusOnly: true })), totals);
    },
  };
}

/**
 * @typedef {{ width: number, height: number }} SankeySize Preferred layout size in CSS pixels.
 */

/**
 * @typedef {{ x: number, y: number }} SankeyPoint
 */

/**
 * @typedef {{ svg: string, width: number, aspectRatio: number, viewBox: string,
 *   flows: { source: string, target: string, magnitude: number, strokeWidth: number,
 *     path: { from: SankeyPoint, c1: SankeyPoint, c2: SankeyPoint, to: SankeyPoint } }[],
 *   controls: { id: string, collapsed: boolean, focusOnly?: boolean, inflow: number, outflow: number,
 *     bounds: { left: number, top: number, width: number, height: number } }[] }} SankeyView
 */
