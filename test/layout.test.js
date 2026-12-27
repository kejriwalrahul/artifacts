import assert from 'node:assert/strict';
import test from 'node:test';
import { createSankeyDiagram, renderSankey } from '../src/sankey-plus.js';

test('widely stacked rows have at least 36 SVG units between nodes', async () => {
  const rows = Array.from({ length: 12 }, (_, i) => `Root,Leaf ${i},1`);
  const diagram = await createSankeyDiagram(['sankey', ...rows].join('\n'), { minRowHeight: 96 });
  const leaves = [...diagram.view().svg.matchAll(
    /data-id="node:Leaf \d+"[^>]*transform="translate\([^,]+,([^)]+)\)"><rect width="[^"]+" height="([^"]+)"/g,
  )].map(([, y, height]) => ({ y: Number(y), height: Number(height) }))
    .sort((a, b) => a.y - b.y);
  assert.equal(leaves.length, 12);
  for (let i = 1; i < leaves.length; i++) {
    assert.ok(leaves[i].y - leaves[i - 1].y - leaves[i - 1].height >= 36);
  }
});

test('automatic ordering reduces crossings in the rendered link paths', async () => {
  const source = `sankey
A,E,2
A,G,5
B,F,2
B,G,1
B,H,3
C,G,6
D,E,2
D,F,6
D,G,6
E,K,1
F,I,2
G,I,2
H,K,1
H,L,4`;
  function crossings(svg) {
    const paths = [...svg.matchAll(/<path d="M([^,]+),([^C]+)C[^"]+ ([^, ]+),([^"]+)"/g)]
      .map((match) => match.slice(1).map(Number));
    assert.equal(paths.length, 14);
    return paths.reduce((count, [x, y, endX, endY], i) =>
      count + paths.slice(0, i).filter(([a, b, c, d]) =>
        x === a && endX === c && (y - b) * (endY - d) < 0).length, 0);
  }
  const baseline = await renderSankey(source);
  const optimized = (await createSankeyDiagram(source)).view().svg;
  assert.equal(crossings(baseline), 6);
  assert.ok(crossings(optimized) < crossings(baseline));
});

test('redraw fits the remaining rows and columns without hiding shared flows', async () => {
  const rows = Array.from({ length: 18 }, (_, i) =>
    `Fan,Row ${i},1\nRow ${i},Leaf ${i},1\nLeaf ${i},End ${i},1`);
  const source = ['sankey', 'Fan,Shared,2', 'Other,Shared,3', 'Shared,Kept,3', ...rows].join('\n');
  const diagram = await createSankeyDiagram(source, { minRowHeight: 64 });
  const expanded = diagram.view();
  const collapsed = diagram.view(new Set(['Fan']));

  const expandedHeight = expanded.width / expanded.aspectRatio;
  assert.ok(expandedHeight >= 18 * 64);
  assert.ok(collapsed.width / collapsed.aspectRatio < expandedHeight / 2);
  assert.ok(collapsed.width < expanded.width);
  assert.match(collapsed.svg, /data-id="node:Kept"/);
  assert.doesNotMatch(collapsed.svg, /data-id="node:(Row|Leaf|End)/);
  assert.ok(collapsed.controls.find(({ id }) => id === 'Fan').collapsed);
  assert.deepEqual(diagram.view(), expanded);
});

test('a collapsed root without visible links still has a node and an expand target', async () => {
  const diagram = await createSankeyDiagram('sankey\nRoot,Branch,4\nBranch,Leaf,4');
  const collapsed = diagram.view(new Set(['Root', 'Branch']));
  assert.match(collapsed.svg, /data-id="node:Root"/);
  assert.doesNotMatch(collapsed.svg, /data-id="(?:node:(?:Branch|Leaf)|link:)/);
  assert.equal(collapsed.controls.length, 1);
  const [root] = collapsed.controls;
  assert.equal(root.id, 'Root');
  assert.equal(root.collapsed, true);
  assert.ok(root.bounds.height * collapsed.width / collapsed.aspectRatio >= 16);

  const reopened = diagram.view(new Set(['Branch']));
  assert.match(reopened.svg, /data-id="node:Branch"/);
  assert.doesNotMatch(reopened.svg, /data-id="node:Leaf"/);
  assert.ok(reopened.controls.find(({ id }) => id === 'Branch').collapsed);
});
