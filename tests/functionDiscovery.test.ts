import test from 'node:test';
import assert from 'node:assert/strict';
import {
  locateFunctionDefinition,
  rankProjectFiles,
} from '../src/utils/functionDiscovery';

test('stops after finding the definition in the parent file', async () => {
  let reads = 0;
  let aiCalls = 0;
  const result = await locateFunctionDefinition({
    functionName: 'target',
    parentFilePath: 'src/main.ts',
    parentFileContent: 'function target() { return true; }',
    projectFiles: ['src/main.ts', 'src/other.ts'],
    getFileContent: async () => { reads += 1; return ''; },
    getAiCandidates: async () => { aiCalls += 1; return []; },
  });

  assert.equal(result?.stage, 'same-file');
  assert.equal(reads, 0);
  assert.equal(aiCalls, 0);
});

test('validates AI candidates in order and ignores paths outside the project', async () => {
  const reads: string[] = [];
  const files: Record<string, string> = {
    'src/wrong.ts': 'target();',
    'src/right.ts': 'export function target() { return 1; }',
  };
  const result = await locateFunctionDefinition({
    functionName: 'target',
    parentFilePath: 'src/main.ts',
    parentFileContent: 'function main() { target(); }',
    projectFiles: ['src/main.ts', 'src/wrong.ts', 'src/right.ts'],
    getFileContent: async (path) => { reads.push(path); return files[path] || ''; },
    getAiCandidates: async () => ['vendor/outside.ts', 'src/wrong.ts', 'src/right.ts'],
  });

  assert.equal(result?.stage, 'ai-candidate');
  assert.equal(result?.filePath, 'src/right.ts');
  assert.deepEqual(reads, ['src/wrong.ts', 'src/right.ts']);
});

test('falls back to project search when AI candidate lookup fails', async () => {
  const result = await locateFunctionDefinition({
    functionName: 'target',
    parentFilePath: 'src/main.ts',
    parentFileContent: 'function main() { target(); }',
    projectFiles: ['src/main.ts', 'src/target.ts'],
    getFileContent: async (path) => path === 'src/target.ts'
      ? 'const target = () => { return 1; };'
      : '',
    getAiCandidates: async () => { throw new Error('AI unavailable'); },
  });

  assert.equal(result?.stage, 'project-search');
  assert.equal(result?.filePath, 'src/target.ts');
});

test('continues project search after an individual file read fails', async () => {
  const result = await locateFunctionDefinition({
    functionName: 'target',
    parentFilePath: 'src/main.ts',
    parentFileContent: 'function main() { target(); }',
    projectFiles: ['src/main.ts', 'src/first.ts', 'src/second.ts'],
    searchConcurrency: 1,
    getFileContent: async (path) => {
      if (path === 'src/first.ts') throw new Error('not found');
      return path === 'src/second.ts' ? 'function target() {}' : '';
    },
    getAiCandidates: async () => [],
  });

  assert.equal(result?.filePath, 'src/second.ts');
  assert.equal(result?.stage, 'project-search');
});

test('returns null after every stage fails', async () => {
  const result = await locateFunctionDefinition({
    functionName: 'target',
    parentFilePath: 'src/main.ts',
    parentFileContent: 'target();',
    projectFiles: ['src/main.ts', 'src/other.ts'],
    getFileContent: async () => 'target();',
    getAiCandidates: async () => ['src/other.ts'],
  });

  assert.equal(result, null);
});

test('does not locate functions inside dependency or generated directories', async () => {
  const result = await locateFunctionDefinition({
    functionName: 'target',
    parentFilePath: 'src/main.ts',
    parentFileContent: 'target();',
    projectFiles: ['src/main.ts', 'node_modules/pkg/index.ts', 'vendor/pkg/target.ts'],
    getFileContent: async () => 'export function target() { return 1; }',
    getAiCandidates: async () => ['node_modules/pkg/index.ts'],
  });

  assert.equal(result, null);
});

test('ranks same-extension and name-related paths first without losing files', () => {
  const ranked = rankProjectFiles(
    ['lib/misc.py', 'src/helper.ts', 'src/load-data.ts', 'src/other.js'],
    'loadData',
    'src/main.ts'
  );

  assert.deepEqual(ranked, [
    'src/load-data.ts',
    'src/helper.ts',
    'lib/misc.py',
    'src/other.js',
  ]);
});
