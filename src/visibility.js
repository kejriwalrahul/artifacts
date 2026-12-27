import { addStubs } from './stubs.js';

export function createVisibility(model, collapseThreshold) {
  const { nodes, links } = model;
  const outgoing = new Map(nodes.map(({ id }) => [id, []]));
  const targets = new Set();
  for (const link of links) {
    outgoing.get(link.source).push(link);
    targets.add(link.target);
  }
  const roots = nodes.filter(({ id }) => !targets.has(id)).map(({ id }) => id);
  const initialCollapsed = [...outgoing]
    .filter(([, children]) => new Set(children.map(({ target }) => target)).size > collapseThreshold)
    .map(([id]) => id);

  function view(collapsed) {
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

  return { initialCollapsed: () => new Set(initialCollapsed), view };
}
