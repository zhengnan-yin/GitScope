import test from 'node:test';
import assert from 'node:assert/strict';
import { createFunctionAnalysisCacheKey } from '../src/utils/functionAnalysisCache';

test('creates stable cache keys for equivalent function definitions', () => {
  const base = {
    branch: 'Main',
    filePath: 'Src\\Parser.cpp',
    functionName: 'Parser::Parse',
    code: 'Result Parser::Parse() { return {}; }',
  };

  assert.equal(
    createFunctionAnalysisCacheKey(base),
    createFunctionAnalysisCacheKey({ ...base, branch: 'main', filePath: 'src/parser.cpp', functionName: 'parser::parse' })
  );
});

test('changes cache keys when branch or function source changes', () => {
  const base = {
    branch: 'main',
    filePath: 'src/parser.cpp',
    functionName: 'Parser::parse',
    code: 'return 1;',
  };

  assert.notEqual(createFunctionAnalysisCacheKey(base), createFunctionAnalysisCacheKey({ ...base, code: 'return 2;' }));
  assert.notEqual(createFunctionAnalysisCacheKey(base), createFunctionAnalysisCacheKey({ ...base, branch: 'dev' }));
});
