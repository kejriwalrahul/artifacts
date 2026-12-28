import { addStubs } from './stubs.js';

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
  const groups = nodes.flatMap(({ id }) => [
    { id, omitted: incoming.get(id).filter(({ source }) => !visible.has(source)), endpoint: 'source' },
    { id, omitted: outgoing.get(id).filter(({ target }) => !visible.has(target)), endpoint: 'target' },
  ]);
  return addStubs({ ...model, nodes, links: included }, model.nodes, groups);
}
