import { addStubs } from './stubs.js';

// Branches carrying at least this share of total root outflow always start open.
const PROTECTED_SHARE = 0.1;
// A "crumb" node carries less than this share of total root outflow.
const CRUMB_SHARE = 0.01;
// Collapse a branch whose hidden nodes are all crumbs once it would hide this many.
const MIN_CRUMB_FAN = 3;

const sumFlow = (links) => links.reduce((sum, { flow }) => sum + flow, 0);

/**
 * Column sizes as the renderer stacks them: each node sits at its longest path from a root,
 * and nodes without outgoing links move to the last column (d3-sankey's "justify" alignment).
 */
export function columnSizes({ nodes, links }) {
  const outgoing = new Map(nodes.map(({ id }) => [id, []]));
  const incoming = new Map(nodes.map(({ id }) => [id, 0]));
  for (const { source, target } of links) {
    outgoing.get(source).push(target);
    incoming.set(target, incoming.get(target) + 1);
  }
  const depth = new Map(nodes.map(({ id }) => [id, 0]));
  const pending = nodes.filter(({ id }) => incoming.get(id) === 0).map(({ id }) => id);
  while (pending.length) {
    const id = pending.shift();
    for (const target of outgoing.get(id)) {
      depth.set(target, Math.max(depth.get(target), depth.get(id) + 1));
      incoming.set(target, incoming.get(target) - 1);
      if (incoming.get(target) === 0) pending.push(target);
    }
  }
  const last = Math.max(0, ...depth.values());
  const sizes = new Array(last + 1).fill(0);
  for (const { id } of nodes) sizes[outgoing.get(id).length ? depth.get(id) : last]++;
  return sizes;
}

export function createVisibility(model, autoCollapseTarget = 12) {
  const { nodes, links } = model;
  const outgoing = new Map(nodes.map(({ id }) => [id, []]));
  const inflow = new Map(nodes.map(({ id }) => [id, 0]));
  for (const link of links) {
    outgoing.get(link.source).push(link);
    inflow.set(link.target, inflow.get(link.target) + link.flow);
  }
  const roots = nodes.filter(({ id }) => !links.some(({ target }) => target === id)).map(({ id }) => id);

  function reachable(collapsed) {
    const visibleNodes = new Set(roots);
    const visibleLinks = new Set();
    const pending = [...roots];
    while (pending.length) {
      const id = pending.pop();
      if (collapsed.has(id)) continue;
      for (const link of outgoing.get(id)) {
        visibleLinks.add(link);
        if (!visibleNodes.has(link.target)) {
          visibleNodes.add(link.target);
          pending.push(link.target);
        }
      }
    }
    return { visibleNodes, visibleLinks };
  }

  function view(collapsed) {
    const { visibleNodes, visibleLinks } = reachable(collapsed);
    const included = nodes.filter(({ id }) => visibleNodes.has(id));
    const controls = included.filter(({ id }) => outgoing.get(id).length > 0)
      .map(({ id }) => ({ id, collapsed: collapsed.has(id) }));
    const groups = controls.filter(({ collapsed }) => collapsed)
      .map(({ id }) => ({ id, omitted: outgoing.get(id), endpoint: 'target' }));
    const visibleModel = {
      ...model, nodes: included, links: links.filter((link) => visibleLinks.has(link)),
    };
    return { ...addStubs(visibleModel, nodes, groups), controls };
  }

  // Squared excess over the target in each column, so the most crowded column dominates.
  const overflow = (collapsed) => columnSizes(view(collapsed).model)
    .reduce((sum, size) => sum + Math.max(0, size - autoCollapseTarget) ** 2, 0);

  function chooseInitialCollapsed() {
    const collapsed = new Set();
    const total = sumFlow(roots.flatMap((id) => outgoing.get(id)));
    if (!(total > 0)) return collapsed;
    const value = (id) => Math.max(inflow.get(id), sumFlow(outgoing.get(id)));
    const isRoot = new Set(roots);

    while (true) {
      const { visibleNodes } = reachable(collapsed);
      const current = overflow(collapsed);
      let best;
      for (const { id } of nodes) {
        if (!visibleNodes.has(id) || isRoot.has(id) || collapsed.has(id) || !outgoing.get(id).length) continue;
        const share = sumFlow(outgoing.get(id)) / total;
        if (share >= PROTECTED_SHARE) continue;
        const next = new Set(collapsed).add(id);
        const remaining = reachable(next).visibleNodes;
        const hidden = [...visibleNodes].filter((node) => !remaining.has(node));
        if (!hidden.length) continue;
        const crumbFan = hidden.length >= MIN_CRUMB_FAN &&
          hidden.every((node) => value(node) / total < CRUMB_SHARE);
        const gain = crumbFan ? hidden.length : current - overflow(next);
        if (gain <= 0) continue;
        // Prefer crumb fans, then the largest reduction in clutter per unit of flow hidden.
        const candidate = { id, crumbFan, score: share > 0 ? gain / share : Infinity };
        if (!best || (candidate.crumbFan && !best.crumbFan) ||
          (candidate.crumbFan === best.crumbFan && candidate.score > best.score)) best = candidate;
      }
      if (!best) return collapsed;
      collapsed.add(best.id);
    }
  }

  const initialCollapsed = chooseInitialCollapsed();
  return { initialCollapsed: () => new Set(initialCollapsed), view };
}
