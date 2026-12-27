export function focusModel(model, focusId) {
  const outgoing = new Map(model.nodes.map(({ id }) => [id, []]));
  const incoming = new Map(model.nodes.map(({ id }) => [id, []]));
  if (!outgoing.has(focusId)) throw new Error(`Unknown Sankey node "${focusId}".`);
  for (const link of model.links) {
    outgoing.get(link.source).push(link);
    incoming.get(link.target).push(link);
  }

  const visible = new Set([focusId]);
  const links = new Set();
  function traverse(edges, endpoint) {
    const pending = [...visible];
    while (pending.length) {
      for (const link of edges.get(pending.pop())) {
        links.add(link);
        const id = link[endpoint];
        if (visible.has(id)) continue;
        visible.add(id);
        pending.push(id);
      }
    }
  }
  traverse(outgoing, 'target');
  traverse(incoming, 'source');

  const nodes = model.nodes.filter(({ id }) => visible.has(id));
  const included = model.links.filter((link) => links.has(link));
  const stubs = new Set();
  for (const { id } of nodes.slice()) {
    const omitted = outgoing.get(id).filter((link) => !links.has(link));
    if (!omitted.length) continue;
    let target = `Omitted from ${id}`;
    while (outgoing.has(target)) target += ' ';
    outgoing.set(target, []);
    nodes.push({ id: target, ast: `focus-stub:${id}` });
    // Keep the original outflow in the layout, but only draw the start of its ribbon.
    stubs.add(target);
    included.push(...omitted.map((link) => ({ ...link, target })));
  }
  return { model: { ...model, nodes, links: included }, stubs };
}
