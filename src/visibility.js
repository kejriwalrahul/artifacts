export function createVisibility({ nodes, links }) {
  const outgoing = new Map(nodes.map(({ id }) => [id, []]));
  const targets = new Set();
  for (const link of links) {
    outgoing.get(link.source).push(link);
    targets.add(link.target);
  }
  const roots = nodes.filter(({ id }) => !targets.has(id)).map(({ id }) => id);

  return (collapsed) => {
    const visibleNodes = new Set(roots);
    const visibleLinks = new Set();
    const pending = [...roots];
    while (pending.length) {
      const id = pending.pop();
      if (collapsed.has(id)) continue;
      for (const link of outgoing.get(id)) {
        visibleLinks.add(link.ast);
        if (!visibleNodes.has(link.target)) {
          visibleNodes.add(link.target);
          pending.push(link.target);
        }
      }
    }

    return {
      nodeIds: new Set(nodes.filter(({ id }) => visibleNodes.has(id)).map(({ ast }) => ast)),
      linkIds: visibleLinks,
      controls: nodes
        .filter(({ id }) => visibleNodes.has(id) && outgoing.get(id).length > 0)
        .map(({ id }) => ({ id, collapsed: collapsed.has(id) })),
    };
  };
}
