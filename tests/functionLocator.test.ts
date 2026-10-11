import test from 'node:test';
import assert from 'node:assert/strict';
import { extractFunctionSnippet } from '../src/utils/functionLocator';

const definitions = [
  ['src/a.ts', 'loadData', 'export async function loadData(x: string) {\n  return x;\n}'],
  ['src/a.ts', 'loadData', 'const loadData = async (x: string) => {\n  return x;\n};'],
  ['pkg/a.go', 'LoadData', 'func (s *Store) LoadData(id string) error {\n return nil\n}'],
  ['src/lib.rs', 'load_data', 'pub async fn load_data() -> Result<()> {\n Ok(())\n}'],
  ['app/a.py', 'load_data', 'async def load_data(value):\n    return value'],
  ['src/A.java', 'loadData', 'public String loadData(String value) {\n return value;\n}'],
  ['src/a.php', 'loadData', 'public function loadData($value) {\n return $value;\n}'],
  ['lib/a.rb', 'load_data', 'def self.load_data(value)\n  value\nend'],
] as const;

for (const [filePath, functionName, source] of definitions) {
  test(`extracts ${functionName} from ${filePath}`, () => {
    const result = extractFunctionSnippet(source, filePath, functionName);
    assert.ok(result);
    assert.equal(result.functionName, functionName);
    assert.equal(result.filePath, filePath);
    assert.equal(result.startLine, 1);
    assert.equal(result.endLine, source.split('\n').length);
    assert.equal(result.code, source);
    assert.equal(result.extraction, 'exact');
  });
}

test('does not treat calls, comments, or strings as definitions', () => {
  const source = [
    'loadData();',
    '// function loadData() { return false; }',
    'const text = "function loadData() { return false; }";',
  ].join('\n');

  assert.equal(extractFunctionSnippet(source, 'src/a.ts', 'loadData'), null);
});

test('ignores braces in strings and comments while extracting brace functions', () => {
  const source = [
    'function loadData() {',
    '  const brace = "}";',
    '  // }',
    '  return { ok: true };',
    '}',
    'function next() {}',
  ].join('\n');

  const result = extractFunctionSnippet(source, 'src/a.ts', 'loadData');
  assert.ok(result);
  assert.equal(result.endLine, 5);
  assert.ok(!result.code.includes('function next'));
});

test('stops Python extraction at the next non-empty peer statement', () => {
  const source = [
    'def load_data():',
    '    if True:',
    '        return 1',
    '',
    'def next_function():',
    '    return 2',
  ].join('\n');

  const result = extractFunctionSnippet(source, 'app/a.py', 'load_data');
  assert.ok(result);
  assert.equal(result.endLine, 4);
  assert.ok(!result.code.includes('next_function'));
});

test('escapes regex characters in function names', () => {
  const source = 'function ordinary() { return 1; }';
  assert.equal(extractFunctionSnippet(source, 'src/a.ts', 'load.*'), null);
});

test('locates a qualified C++ method defined outside its class', () => {
  const source = `
Result Parser::parse() {
  return buildResult();
}`;
  const result = extractFunctionSnippet(source, 'src/parser.cpp', 'Parser::parse');

  assert.ok(result);
  assert.equal(result.functionName, 'Parser::parse');
  assert.match(result.code, /Parser::parse/);
});

test('locates a qualified method defined inline in the matching class only', () => {
  const source = `
class Other {
public:
  int parse() { return 0; }
};
class Parser {
public:
  int parse() { return 1; }
};`;
  const result = extractFunctionSnippet(source, 'src/parser.hpp', 'Parser::parse');

  assert.ok(result);
  assert.match(result.code, /return 1/);
  assert.doesNotMatch(result.code, /return 0/);
});

test('does not fall back to a method in a different class for a qualified name', () => {
  const source = `class Other { public: int parse() { return 0; } };`;
  const result = extractFunctionSnippet(source, 'src/parser.hpp', 'Parser::parse');

  assert.equal(result, null);
});

test('ignores commented class declarations when locating qualified inline methods', () => {
  const source = `
/* class Parser {
  int parse() { return 0; }
} */
class Parser {
  int parse() { return 1; }
};`;
  const result = extractFunctionSnippet(source, 'src/parser.hpp', 'Parser::parse');

  assert.ok(result);
  assert.match(result.code, /return 1/);
  assert.doesNotMatch(result.code, /return 0/);
});

test('locates dot-qualified methods inside matching Java classes', () => {
  const source = `class Parser { public Result parse() { return result; } }`;
  const result = extractFunctionSnippet(source, 'src/Parser.java', 'Parser.parse');

  assert.ok(result);
  assert.equal(result.functionName, 'Parser.parse');
  assert.match(result.code, /return result/);
});
