import assert from 'node:assert/strict';
import test from 'node:test';
import { createVisibility } from '../src/visibility.js';

const nodes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((id) => ({ id, ast: `node:${id}` }));
const links = ['AC', 'BC', 'CD', 'AE', 'EF', 'CD', 'GH'].map(([source, target], index) => ({
  source, target, ast: `link:${index}`,
}));
const visibility = createVisibility({ nodes, links }, 8, -1);

test('collapsing a root cuts its links but leaves shared descendants and unrelated flows', () => {
  const { model, stubs, controls } = visibility.view(new Set(['A']));
  assert.deepEqual(model.nodes.filter(({ id }) => !stubs.has(id)).map(({ id }) => id),
    ['A', 'B', 'C', 'D', 'G', 'H']);
  assert.deepEqual(model.links.filter(({ target }) => !stubs.has(target)).map(({ ast }) => ast),
    ['link:1', 'link:2', 'link:5', 'link:6']);
  assert.deepEqual(model.links.filter(({ target }) => stubs.has(target)).map(({ ast }) => ast),
    ['link:0', 'link:3']);
  assert.deepEqual(controls, [
    { id: 'A', collapsed: true }, { id: 'B', collapsed: false },
    { id: 'C', collapsed: false }, { id: 'G', collapsed: false },
  ]);
});

test('reopening a branch preserves a nested collapse but restores its siblings', () => {
  const collapsed = new Set(['A', 'E']);
  assert.equal(visibility.view(collapsed).controls.some(({ id }) => id === 'E'), false);

  collapsed.delete('A');
  const { model, stubs, controls } = visibility.view(collapsed);
  assert.equal(model.nodes.some(({ id }) => id === 'E'), true);
  assert.equal(model.nodes.some(({ id }) => id === 'F'), false);
  assert.equal(model.links.find(({ ast }) => ast === 'link:0').target, 'C');
  assert.ok(stubs.has(model.links.find(({ ast }) => ast === 'link:4').target));
  assert.deepEqual(controls.find(({ id }) => id === 'E'), { id: 'E', collapsed: true });
});
