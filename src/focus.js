export function focusModel(model, focusId) {
  const outgoing = new Map(model.nodes.map(({ id }) => [id, []]));
  const incoming = new Map(model.nodes.map(({ id }) => [id, []]));
  if (!outgoing.has(focusId)) throw new Error(`Unknown Sankey node "${focusId}".`);
  for (const link of model.links) {
    outgoing.get(link.source).push(link);
    incoming.get(link.target).push(link);
  }

  const visible = new Set([focusId]);
  const downstream = [focusId];
  for (const id of downstream) {
    for (const { target } of outgoing.get(id)) {
      if (visible.has(target)) continue;
      visible.add(target);
      downstream.push(target);
    }
  }
  for (const id of downstream) {
    for (const { source } of incoming.get(id)) visible.add(source);
  }

  const nodes = model.nodes.filter(({ id }) => visible.has(id));
  const included = model.links.filter(({ source, target }) => visible.has(source) && visible.has(target));
  const stubs = new Set();
  function addStubs(id, links, endpoint) {
    const omitted = links.filter((link) => !visible.has(link[endpoint]));
    if (!omitted.length) return;
    let stub = `Omitted ${endpoint} for ${id}`;
    while (outgoing.has(stub) || stubs.has(stub)) stub += ' ';
    nodes.push({ id: stub, ast: `focus-stub:${stub}` });
    stubs.add(stub);
    for (const link of omitted) included.push({ ...link, [endpoint]: stub });
  }
  for (const { id } of nodes.slice()) {
    addStubs(id, incoming.get(id), 'source');
    addStubs(id, outgoing.get(id), 'target');
  }
  return { model: { ...model, nodes, links: included }, stubs };
}
