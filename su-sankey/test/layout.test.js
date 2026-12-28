import assert from 'node:assert/strict';
import test from 'node:test';
import { createSankeyDiagram, renderSankey } from '../src/su-sankey.js';

function assertStub(svg, source, target, direction = 'out') {
  const stub = svg.match(new RegExp(`data-id="link:${source}-&gt;${target}"[^>]*><path d="([^"]+)"`));
  assert.ok(stub, `Expected a stub for ${source} → ${target}`);
  const [, start, startY, end, endY] = stub[1].match(/^M([^,]+),([^C]+)C.+ ([^, ]+),([^,]+)$/);
  assert.ok(Number(end) - Number(start) > 0 && Number(end) - Number(start) <= 40.01);
  assert.equal(startY, endY);
  const visible = direction === 'in' ? target : source;
  const [, x, width] = svg.match(new RegExp(`data-id="node:${visible}"[^>]*transform="translate\\(([^,]+),[^)]+\\)"><rect width="([^"]+)"`));
  assert.equal(direction === 'in' ? Number(end) : Number(start),
    Number(x) + (direction === 'out' ? Number(width) : 0));
}

test('size fits the container width and height, with minimum column width and row height', async () => {
  const source = 'sankey\nA,B,3\nA,C,2\nB,D,3\nC,D,2';
  const diagram = await createSankeyDiagram(source, { minRowHeight: 96, minColumnWidth: 160 });
  const wide = diagram.view(undefined, { width: 900.7, height: 500 });
  assert.equal(wide.width, 900);
  assert.equal(Math.round(wide.width / wide.aspectRatio), 500);

  const narrow = diagram.view(undefined, { width: 200, height: 100 });
  assert.ok(narrow.width >= 3 * 160 && narrow.width <= 3 * 160 + 1);
  assert.ok(narrow.width / narrow.aspectRatio >= 2 * 96);

  const collapsed = diagram.view(new Set(['B', 'C']), { width: 900, height: 500 });
  assert.ok(collapsed.width <= 900 && collapsed.width >= 2 * 160);
  assert.equal(diagram.focus('B', { width: 700, height: 400 }).width, 700);
  assert.throws(() => diagram.view(undefined, { width: 0, height: 10 }), /positive width/);
});

test('focused views keep direct feeders and truncate deeper inflows and unrelated outflows', async () => {
  const diagram = await createSankeyDiagram(`sankey
Origin,Root,9
Root,Selected,5
Selected,Merge,5
Remote,Alternative,2
Alternative,Feeder,2
Feeder,Merge,2
Merge,End,7
Root,Excluded,4
Feeder,Other,3
Independent,Separate,1`);
  const { svg, controls, flows } = diagram.focus('Selected');
  assert.deepEqual(controls.map(({ id }) => id), [
    'Root', 'Selected', 'Merge', 'Feeder', 'End',
  ]);
  assert.match(svg, /data-id="link:Feeder-&gt;Merge"/);
  for (const [source, target, direction] of [
    ['Root', 'Excluded', 'out'], ['Feeder', 'Other', 'out'],
    ['Origin', 'Root', 'in'], ['Alternative', 'Feeder', 'in'],
  ]) {
    assertStub(svg, source, target, direction);
  }
  assert.equal(flows.find(({ source, target }) => source === 'Origin' && target === 'Root').magnitude, 9);
  assert.equal(flows.find(({ source, target }) => source === 'Root' && target === 'Excluded').magnitude, 4);
  assert.ok(flows.every(({ source, target }) => source !== 'Remote' && target !== 'Separate'));
  assert.doesNotMatch(svg, /data-id="(?:node:(?:Origin|Remote|Alternative|Excluded|Other|Independent)|link:Remote|stub:)/);
  assert.match(diagram.view().svg, /data-id="node:Excluded"/);
  assert.throws(() => diagram.focus('Missing'), /Unknown Sankey node/);
});

test('flow geometry identifies each ribbon and preserves its original magnitude after collapse', async () => {
  const diagram = await createSankeyDiagram('sankey\nA & B,C,1.005\nA & B,C,2\nC,D,3.005');
  for (const collapsed of [new Set(), new Set(['A & B'])]) {
    const { svg, viewBox, flows } = diagram.view(collapsed);
    assert.equal(viewBox, svg.match(/viewBox="([^"]+)"/)[1]);
    assert.deepEqual(flows.map(({ source, target, magnitude }) => [source, target, magnitude]),
      collapsed.size ? [['A & B', 'C', 1.005], ['A & B', 'C', 2]] :
        [['A & B', 'C', 1.005], ['A & B', 'C', 2], ['C', 'D', 3.005]]);
    for (const { path: { from, to }, strokeWidth } of flows) {
      assert.ok(strokeWidth > 0);
      if (collapsed.size) assert.ok(to.y === from.y && to.x - from.x <= 40);
    }
  }
});

test('node totals count original links once and do not change with visibility', async () => {
  const diagram = await createSankeyDiagram('sankey\nA,B,2\nA,B,3\nX,B,4\nB,C,1\nB,D,7');
  for (const view of [diagram.view(), diagram.view(new Set(['B'])), diagram.focus('C')]) {
    const { inflow, outflow } = view.controls.find(({ id }) => id === 'B');
    assert.deepEqual({ inflow, outflow }, { inflow: 9, outflow: 8 });
  }
  const { inflow, outflow } = diagram.view().controls.find(({ id }) => id === 'C');
  assert.deepEqual({ inflow, outflow }, { inflow: 1, outflow: 0 });
});

test('diagram height follows the densest layer with at least 56 SVG units between stacked nodes', async () => {
  const rows = Array.from({ length: 12 }, (_, i) => `Root,Leaf ${i},1`);
  const diagram = await createSankeyDiagram(['sankey', ...rows].join('\n'), { minRowHeight: 144, nodePadding: 56 });
  const view = diagram.view(new Set(), { width: 900, height: 500 });
  assert.ok(view.width / view.aspectRatio >= 12 * 144);
  const leaves = [...view.svg.matchAll(
    /data-id="node:Leaf \d+"[^>]*transform="translate\([^,]+,([^)]+)\)"><rect width="[^"]+" height="([^"]+)"/g,
  )].map(([, y, height]) => ({ y: Number(y), height: Number(height) }))
    .sort((a, b) => a.y - b.y);
  assert.equal(leaves.length, 12);
  for (let i = 1; i < leaves.length; i++) {
    assert.ok(leaves[i].y - leaves[i - 1].y - leaves[i - 1].height >= 56);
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
  const expanded = diagram.view(new Set());
  const collapsed = diagram.view(new Set(['Fan']));

  const expandedHeight = expanded.width / expanded.aspectRatio;
  assert.ok(expandedHeight >= 18 * 64);
  assert.ok(collapsed.width / collapsed.aspectRatio < expandedHeight / 2);
  assert.ok(collapsed.width < expanded.width);
  assert.match(collapsed.svg, /data-id="node:Kept"/);
  assert.match(collapsed.svg, /data-id="link:Other-&gt;Shared"/);
  assertStub(collapsed.svg, 'Fan', 'Shared');
  assert.doesNotMatch(collapsed.svg, /data-id="node:(Row|Leaf|End)/);
  assert.ok(collapsed.controls.find(({ id }) => id === 'Fan').collapsed);
  assert.deepEqual(diagram.view(new Set()), expanded);
});

test('a collapsed root has outgoing stubs and an expand target', async () => {
  const diagram = await createSankeyDiagram('sankey\nRoot,Branch,4\nBranch,Leaf,4');
  const collapsed = diagram.view(new Set(['Root', 'Branch']));
  assert.match(collapsed.svg, /data-id="node:Root"/);
  assert.doesNotMatch(collapsed.svg, /data-id="(?:node:(?:Branch|Leaf)|link:Branch|stub:)/);
  assertStub(collapsed.svg, 'Root', 'Branch');
  assert.equal(collapsed.controls.length, 1);
  const [root] = collapsed.controls;
  assert.equal(root.id, 'Root');
  assert.equal(root.collapsed, true);
  assert.ok(root.bounds.height * collapsed.width / collapsed.aspectRatio >= 16);

  const reopened = diagram.view(new Set(['Branch']));
  assert.match(reopened.svg, /data-id="node:Branch"/);
  assert.doesNotMatch(reopened.svg, /data-id="node:Leaf"/);
  assertStub(reopened.svg, 'Branch', 'Leaf');
  assert.ok(reopened.controls.find(({ id }) => id === 'Branch').collapsed);
});

test('only branches with more than eight distinct direct children start collapsed by default', async () => {
  const diagram = await createSankeyDiagram([
    'sankey', 'Eight,E0,1',
    ...Array.from({ length: 8 }, (_, i) => `Eight,E${i},1`),
    ...Array.from({ length: 9 }, (_, i) => `Nine,N${i},1\nN0,T${i},1`),
  ].join('\n'));
  const collapsed = diagram.initialCollapsed();
  assert.deepEqual(collapsed, new Set(['Nine', 'N0']));
  const initial = diagram.view();
  assert.equal(initial.controls.find(({ id }) => id === 'Eight').collapsed, false);
  assert.equal(initial.controls.find(({ id }) => id === 'Nine').collapsed, true);
  assert.doesNotMatch(initial.svg, /data-id="node:N\d/);
  assertStub(initial.svg, 'Nine', 'N0');

  collapsed.delete('Nine');
  const reopened = diagram.view(collapsed);
  assert.equal(reopened.controls.find(({ id }) => id === 'Nine').collapsed, false);
  assert.equal(reopened.controls.find(({ id }) => id === 'N0').collapsed, true);
  assert.doesNotMatch(reopened.svg, /data-id="node:T\d/);
  assert.match(diagram.view(new Set()).svg, /data-id="node:T8"/);
  assert.equal(diagram.view().controls.find(({ id }) => id === 'Nine').collapsed, true);
});

test('a custom collapse threshold overrides the default', async () => {
  const source = 'sankey\nRoot,A,1\nRoot,B,1\nA,End,1';
  const diagram = await createSankeyDiagram(source, { collapseThreshold: 1 });
  assert.deepEqual(diagram.initialCollapsed(), new Set(['Root']));
  assertStub(diagram.view().svg, 'Root', 'A');

  const zero = await createSankeyDiagram(source, { collapseThreshold: 0 });
  assert.deepEqual(zero.initialCollapsed(), new Set(['Root', 'A']));
  for (const collapseThreshold of [-2, 1.5, Infinity]) {
    await assert.rejects(createSankeyDiagram(source, { collapseThreshold }), /collapseThreshold/);
  }
});

test('minimum flow uses outgoing weights as a share of total root outflow', async () => {
  const source = `sankey
Root,Small,31
Root,Exact,29
Other,Large,40
Small,A,2
Small,B,3
Exact,C,29
Large,D,40`;
  const flowOnly = await createSankeyDiagram(source, { collapseThreshold: -1, minFlowToExpand: 29 });
  assert.deepEqual(flowOnly.initialCollapsed(), new Set(['Small']));
  assertStub(flowOnly.view().svg, 'Small', 'A');

  const combined = await createSankeyDiagram(source, { collapseThreshold: 1, minFlowToExpand: 29 });
  assert.deepEqual(combined.initialCollapsed(), new Set(['Root', 'Small']));
  const neither = await createSankeyDiagram(source, { collapseThreshold: -1, minFlowToExpand: -1 });
  assert.deepEqual(neither.initialCollapsed(), new Set());
});

test('the flow threshold ignores zero total root flow and rejects invalid percentages', async () => {
  const source = 'sankey\nRoot,Leaf,0';
  const diagram = await createSankeyDiagram(source, { minFlowToExpand: 12.5 });
  assert.deepEqual(diagram.initialCollapsed(), new Set());
  for (const minFlowToExpand of [-0.5, 100.01, Infinity]) {
    await assert.rejects(createSankeyDiagram(source, { minFlowToExpand }), /minFlowToExpand/);
  }
});
