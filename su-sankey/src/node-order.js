function countInversions(values, scratch, start = 0, end = values.length) {
  if (end - start < 2) return 0;
  const middle = (start + end) >> 1;
  let count = countInversions(values, scratch, start, middle) +
    countInversions(values, scratch, middle, end);
  let left = start;
  let right = middle;
  for (let i = start; i < end; i++) {
    if (left < middle && (right === end || values[left] <= values[right])) {
      scratch[i] = values[left++];
    } else {
      scratch[i] = values[right++];
      count += middle - left;
    }
  }
  for (let i = start; i < end; i++) values[i] = scratch[i];
  return count;
}

function countCrossings(layout) {
  // Links spanning the same columns cross when their endpoint order reverses.
  const spans = new Map();
  for (const { source, target, path } of layout.links) {
    const key = `${layout.nodes[source].layer}:${layout.nodes[target].layer}`;
    if (!spans.has(key)) spans.set(key, []);
    spans.get(key).push(path);
  }
  let total = 0;
  for (const paths of spans.values()) {
    paths.sort((a, b) => a.from.y - b.from.y || a.to.y - b.to.y);
    total += countInversions(paths.map(({ to }) => to.y), []);
  }
  return total;
}

export function optimizeNodeOrder(model, baseline, layOut) {
  let best = baseline;
  let crossings = countCrossings(best);
  if (!crossings) return best;

  const columns = Array.from({ length: Math.max(...baseline.nodes.map(({ layer }) => layer)) + 1 },
    () => []);
  const positions = new Map();
  for (const { id, layer } of [...baseline.nodes].sort((a, b) => a.y0 - b.y0)) {
    columns[layer].push(id);
    positions.set(id, { incoming: [], outgoing: [], rank: 0 });
  }
  for (const { source, target } of model.links) {
    positions.get(source).outgoing.push(positions.get(target));
    positions.get(target).incoming.push(positions.get(source));
  }
  const rank = (column) => column.forEach((id, index) => {
    positions.get(id).rank = (index + 0.5) / column.length;
  });
  columns.forEach(rank);
  const nodesById = new Map(model.nodes.map((node) => [node.id, node]));

  for (const direction of ['incoming', 'outgoing', 'incoming', 'outgoing']) {
    const sweep = direction === 'incoming' ? columns : [...columns].reverse();
    for (const column of sweep) {
      const scores = new Map(column.map((id) => {
        const node = positions.get(id);
        const neighbors = node[direction];
        return [id, neighbors.length
          ? neighbors.reduce((total, other) => total + other.rank, 0) / neighbors.length
          : node.rank];
      }));
      column.sort((a, b) => scores.get(a) - scores.get(b));
      rank(column);
    }
    const candidate = layOut({ ...model, nodes: columns.flat().map((id) => nodesById.get(id)) });
    const score = countCrossings(candidate);
    if (score < crossings) {
      best = candidate;
      crossings = score;
      if (!score) break;
    }
  }
  return best;
}
