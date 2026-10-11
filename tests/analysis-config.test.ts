import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFunctionAnalysisMaxDepth } from '../src/utils/analysis-config';

test('defaults function analysis depth to 2', () => {
  assert.equal(parseFunctionAnalysisMaxDepth(undefined), 2);
  assert.equal(parseFunctionAnalysisMaxDepth(''), 2);
});

test('accepts a non-negative integer depth', () => {
  assert.equal(parseFunctionAnalysisMaxDepth('0'), 0);
  assert.equal(parseFunctionAnalysisMaxDepth('4'), 4);
});

test('rejects negative, fractional, and non-numeric depths', () => {
  for (const value of ['-1', '1.5', 'abc']) {
    assert.equal(parseFunctionAnalysisMaxDepth(value), 2);
  }
});
