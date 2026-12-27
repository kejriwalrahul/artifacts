import assert from 'node:assert/strict';
import test from 'node:test';
import { createSankeyDiagram } from '../src/sankey-plus.js';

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
