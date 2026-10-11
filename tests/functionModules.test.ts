import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeFunctionModules } from '../src/utils/functionModules';

test('normalizes module count, colors, duplicate assignments, and missing nodes', () => {
  const raw = Array.from({ length: 12 }, (_, index) => ({
    id: `m${index}`,
    name: `Module ${index}`,
    description: '',
    color: index === 0 ? 'invalid' : '#123456',
    nodeIds: index === 0 ? ['root', 'a', 'unknown'] : index === 1 ? ['a'] : [],
  }));
  const modules = normalizeFunctionModules(raw, ['root', 'a', 'b']);

  assert.equal(modules.length, 1);
  assert.equal(new Set(modules.map((module) => module.color)).size, 1);
  assert.equal(new Set(modules.map((module) => module.id)).size, 1);
  assert.deepEqual(modules[0].nodeIds, ['root', 'a', 'b']);
  assert.deepEqual(modules.flatMap((module) => module.nodeIds).sort(), ['a', 'b', 'root']);
});

test('limits non-empty modules to ten with distinct colors', () => {
  const raw = Array.from({ length: 12 }, (_, index) => ({ name: `M${index}`, nodeIds: [`n${index}`] }));
  const modules = normalizeFunctionModules(raw, Array.from({ length: 12 }, (_, index) => `n${index}`));
  assert.equal(modules.length, 10);
  assert.equal(new Set(modules.map((module) => module.color)).size, 10);
  assert.equal(new Set(modules.flatMap((module) => module.nodeIds)).size, 12);
});

test('returns no modules when AI result is empty', () => {
  assert.deepEqual(normalizeFunctionModules([], ['root']), []);
});
