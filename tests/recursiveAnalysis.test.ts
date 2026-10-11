import test from 'node:test';
import assert from 'node:assert/strict';
import type { SubFunctionItem } from '../src/types';
import type { LocatedFunction } from '../src/utils/functionDiscovery';
import {
  analyzeFunctionGraphRecursively,
  createFunctionNodeId,
} from '../src/utils/recursiveAnalysis';

function node(
  name: string,
  recommendation: -1 | 0 | 1,
  depth = 1
): SubFunctionItem {
  return {
    id: `root/${name}`,
    name,
    filePath: `src/${name}.ts`,
    callerFilePath: 'src/main.ts',
    description: name,
    drillDownRecommendation: recommendation,
    depth,
    status: 'idle',
  };
}

function located(name: string, filePath = `src/${name}.ts`): LocatedFunction {
  return {
    functionName: name,
    filePath,
    code: `function ${name}() { return true; }`,
    startLine: 1,
    endLine: 1,
    extraction: 'exact',
    stage: 'same-file',
  };
}

test('analyzes recommendations 0 and 1 but skips -1 and over-depth children', async () => {
  const analyzed: string[] = [];
  const updates: Array<{ id: string; patch: Partial<SubFunctionItem> }> = [];

  await analyzeFunctionGraphRecursively({
    rootId: 'root',
    initialNodes: [node('required', 1), node('uncertain', 0), node('ignored', -1)],
    maxDepth: 1,
    locate: async (item) => located(item.name),
    analyze: async (item, definition) => {
      analyzed.push(`${item.name}:${definition.code}`);
      return [node(`${item.name}Child`, 1, 2)];
    },
    onNodeUpdate: (id, patch) => updates.push({ id, patch }),
  });

  assert.deepEqual(analyzed.map((value) => value.split(':')[0]), ['required', 'uncertain']);
  assert.ok(updates.some(({ id, patch }) => id === 'root/ignored' && patch.status === 'skipped'));
  const completed = updates.filter(({ patch }) => patch.status === 'analyzed');
  assert.equal(completed.length, 2);
  for (const { patch } of completed) {
    assert.equal(patch.children?.[0].status, 'skipped');
    assert.match(patch.children?.[0].stopReason || '', /最大递归深度/);
  }
});

test('stops an ancestor cycle and does not analyze the same definition twice', async () => {
  const analyzed: string[] = [];
  const skippedReasons: string[] = [];
  const first = node('first', 1);
  const duplicate = node('alias', 1);

  await analyzeFunctionGraphRecursively({
    rootId: 'root',
    initialNodes: [first, duplicate],
    maxDepth: 3,
    locate: async (item) => located(item.name, 'src/shared.ts'),
    analyze: async (item) => {
      analyzed.push(item.name);
      return item.name === 'first' ? [node('first', 1, 2)] : [];
    },
    onNodeUpdate: (_id, patch) => {
      if (patch.status === 'skipped' && patch.stopReason) skippedReasons.push(patch.stopReason);
    },
  });

  assert.deepEqual(analyzed, ['first', 'alias']);
  assert.ok(skippedReasons.some((reason) => /循环调用/.test(reason)));
});

test('deduplicates nodes resolving to the same file and function name', async () => {
  let analysisCount = 0;
  await analyzeFunctionGraphRecursively({
    rootId: 'root',
    initialNodes: [node('same', 1), { ...node('same', 1), id: 'root/same-duplicate' }],
    maxDepth: 2,
    locate: async () => located('same', 'src/shared.ts'),
    analyze: async () => { analysisCount += 1; return []; },
    onNodeUpdate: () => undefined,
  });

  assert.equal(analysisCount, 1);
});

test('continues after a node error and passes only the located snippet to analysis', async () => {
  const analyzedCodes: string[] = [];
  const errors: string[] = [];
  await analyzeFunctionGraphRecursively({
    rootId: 'root',
    initialNodes: [node('broken', 1), node('healthy', 1)],
    maxDepth: 2,
    locate: async (item) => {
      if (item.name === 'broken') throw new Error('network failed');
      return located('healthy');
    },
    analyze: async (_item, definition) => {
      analyzedCodes.push(definition.code);
      return [];
    },
    onNodeUpdate: (_id, patch) => {
      if (patch.status === 'error' && patch.stopReason) errors.push(patch.stopReason);
    },
  });

  assert.deepEqual(analyzedCodes, ['function healthy() { return true; }']);
  assert.deepEqual(errors, ['network failed']);
});

test('creates stable node IDs from parent, path, name, and sibling index', () => {
  assert.equal(
    createFunctionNodeId('root/a', 'Src\\Service.ts', 'load data', 2),
    'root/a/src_service_ts/load_data/2'
  );
});

test('reuses cached children without another AI analysis and continues recursion', async () => {
  const cache = new Map<string, { children: SubFunctionItem[]; aiRequest?: unknown; aiResponse?: unknown }>();
  const cacheEvents: string[] = [];
  let analysisCount = 0;

  const run = () => analyzeFunctionGraphRecursively({
    rootId: 'root',
    initialNodes: [node('parent', 1)],
    maxDepth: 2,
    locate: async (item) => located(item.name),
    analyze: async (item) => {
      analysisCount += 1;
      return {
        children: item.name === 'parent' ? [node('child', 1, 2)] : [],
        aiRequest: { functionName: item.name },
        aiResponse: { ok: true },
      };
    },
    getCachedAnalysis: async (item) => cache.get(item.name) || null,
    setCachedAnalysis: async (item, _definition, result) => { cache.set(item.name, result); },
    onCacheEvent: (item, _definition, status) => cacheEvents.push(`${item.name}:${status}`),
    onNodeUpdate: () => undefined,
  });

  await run();
  await run();

  assert.equal(analysisCount, 2);
  assert.deepEqual(cacheEvents, ['parent:miss', 'child:miss', 'parent:hit', 'child:hit']);
});
