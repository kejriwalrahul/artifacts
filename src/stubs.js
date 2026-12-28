export function addStubs(model, originalNodes, groups) {
  const reserved = new Set(originalNodes.map(({ id }) => id));
  const nodes = [...model.nodes];
  const links = [...model.links];
  const stubs = new Set();
  for (const { id, omitted, endpoint } of groups) {
    if (!omitted.length) continue;
    let stub = `Omitted ${endpoint} for ${id}`;
    while (reserved.has(stub)) stub += ' ';
    reserved.add(stub);
    stubs.add(stub);
    nodes.push({ id: stub, ast: `stub:${stub}` });
    for (const link of omitted) links.push({ ...link, [endpoint]: stub, originalLink: link });
  }
  return { model: { ...model, nodes, links }, stubs };
}
