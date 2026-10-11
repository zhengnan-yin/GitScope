import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCandidatePaths } from '../src/utils/ai';

test('keeps only unique candidate files from the project in AI order', () => {
  const projectFiles = ['src/main.ts', 'src/service.ts', 'src/helper.ts'];
  assert.deepEqual(
    normalizeCandidatePaths(
      ['outside.ts', './src/service.ts', 'SRC/SERVICE.TS', 'src/helper.ts'],
      projectFiles
    ),
    ['src/service.ts', 'src/helper.ts']
  );
});

test('rejects non-array values and applies the candidate limit', () => {
  assert.deepEqual(normalizeCandidatePaths(null, ['a.ts']), []);
  assert.deepEqual(
    normalizeCandidatePaths(['a.ts', 'b.ts', 'c.ts'], ['a.ts', 'b.ts', 'c.ts'], 2),
    ['a.ts', 'b.ts']
  );
});
