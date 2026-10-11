import test from 'node:test';
import assert from 'node:assert/strict';
import type { SubFunctionAnalysisPayload } from '../src/types';
import { findSubFunctionPayloadForLog } from '../src/utils/workLogPayload';

function payload(id: string, filePath: string): SubFunctionAnalysisPayload {
  return {
    id,
    parentFunction: 'Parser::parse',
    filePath,
    result: {
      parentFunction: { name: 'Parser::parse', filePath, description: '' },
      subFunctions: [],
    },
    aiRequest: { filePath },
    aiResponse: { filePath },
    timestamp: '12:00:00',
    functionIdentity: `${filePath}::parser::parse`,
    cacheStatus: 'miss',
  };
}

test('matches recursive AI payloads by unique log id when function names repeat', () => {
  const first = payload('log-node-a', 'src/a.cpp');
  const second = payload('log-node-b', 'src/b.cpp');

  assert.equal(
    findSubFunctionPayloadForLog({ id: 'log-node-b', title: 'Parser::parse', summary: '' }, [first, second]),
    second
  );
});
