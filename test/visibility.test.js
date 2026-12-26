import assert from 'node:assert/strict';
import test from 'node:test';
import { createVisibility } from '../src/visibility.js';

const nodes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((id) => ({ id, ast: `node:${id}` }));
const links = ['AC', 'BC', 'CD', 'AE', 'EF', 'CD', 'GH'].map(([source, target], index) => ({
  source, target, ast: `link:${index}`,
}));
const visibility = createVisibility({ nodes, links });

test('collapsing a root cuts its links but leaves shared descendants and unrelated flows', () => {
  const { nodeIds, linkIds, controls } = visibility(new Set(['A']));
  assert.deepEqual([...nodeIds], ['node:A', 'node:B', 'node:C', 'node:D', 'node:G', 'node:H']);
  assert.deepEqual([...linkIds].sort(), ['link:1', 'link:2', 'link:5', 'link:6']);
  assert.deepEqual(controls, [
    { id: 'A', collapsed: true }, { id: 'B', collapsed: false },
    { id: 'C', collapsed: false }, { id: 'G', collapsed: false },
  ]);
});

test('reopening a branch preserves a nested collapse but restores its siblings', () => {
  const collapsed = new Set(['A', 'E']);
  assert.equal(visibility(collapsed).controls.some(({ id }) => id === 'E'), false);

  collapsed.delete('A');
  const { nodeIds, linkIds, controls } = visibility(collapsed);
  assert.equal(nodeIds.has('node:E'), true);
  assert.equal(nodeIds.has('node:F'), false);
  assert.equal(linkIds.has('link:0'), true);
  assert.equal(linkIds.has('link:4'), false);
  assert.deepEqual(controls.find(({ id }) => id === 'E'), { id: 'E', collapsed: true });
});
