import test from 'node:test';
import assert from 'node:assert/strict';
import { CORE_SUBFUNCTION_RULES, QUALIFIED_METHOD_RULES } from '../src/utils/subFunctionPrompt';

test('core sub-function rules exclude routine data and string operations', () => {
  assert.match(CORE_SUBFUNCTION_RULES, /核心功能流程/);
  assert.match(CORE_SUBFUNCTION_RULES, /数据结构/);
  assert.match(CORE_SUBFUNCTION_RULES, /字符串/);
  assert.match(CORE_SUBFUNCTION_RULES, /日志/);
  assert.match(CORE_SUBFUNCTION_RULES, /getter\/setter/);
  assert.match(CORE_SUBFUNCTION_RULES, /不得返回/);
  assert.match(CORE_SUBFUNCTION_RULES, /允许返回 0 个/);
});

test('qualified method rules require class names for object-oriented languages', () => {
  assert.match(QUALIFIED_METHOD_RULES, /ClassName::method/);
  assert.match(QUALIFIED_METHOD_RULES, /ClassName\.method/);
  assert.match(QUALIFIED_METHOD_RULES, /面向对象/);
  assert.match(QUALIFIED_METHOD_RULES, /必须/);
});
