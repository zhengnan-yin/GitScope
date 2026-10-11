# 函数调用链分析优化实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 让关键子函数分析聚焦核心流程、支持类限定方法定位，并通过可持久化缓存避免重复 AI 下钻，同时在日志中准确展示 AI 报文与缓存状态。

**架构：** 将限定函数名解析和内容哈希放入独立纯 TypeScript 工具；递归调度器通过缓存查询/写入回调复用子树；React 层负责维护缓存状态、写入工程快照并产生带唯一 payload ID 的日志。服务端提示词继续使用现有 JSON Schema，仅收紧筛选和命名语义。

**技术栈：** TypeScript、React 19、Node `node:test`、Express、Google Gemini SDK、LocalStorage。

---

## 文件结构

- 创建 `src/utils/functionAnalysisCache.ts`：限定名规范化、稳定代码哈希和缓存键生成。
- 创建 `tests/functionAnalysisCache.test.ts`：缓存键相等性与代码变化失效测试。
- 修改 `src/utils/functionLocator.ts`：支持类限定定义和对应类作用域内的内联方法。
- 修改 `tests/functionLocator.test.ts`：覆盖 C++ 限定名、类内联定义和同名隔离。
- 修改 `src/utils/recursiveAnalysis.ts`：通过回调查询/保存缓存并复用缓存子树。
- 修改 `tests/recursiveAnalysis.test.ts`：覆盖缓存命中、未命中、继续递归和 AI 调用次数。
- 修改 `server.ts`：收紧关键子函数提示词及面向对象方法命名约束。
- 创建 `src/utils/subFunctionPrompt.ts` 与 `tests/subFunctionPrompt.test.ts`：提供可测试的提示词规则常量。
- 修改 `src/types.ts`、`src/App.tsx`、`src/components/WorkLogPanel.tsx`：缓存模型、唯一日志关联、缓存状态展示。
- 修改 `src/utils/analysisStorage.ts`：将缓存写入工程 Markdown。

### 任务 1：限定函数名解析与定位

**文件：**
- 修改：`src/utils/functionLocator.ts`
- 测试：`tests/functionLocator.test.ts`

- [x] **步骤 1：编写失败的测试**

添加测试，分别断言 `Parser::parse` 能提取类外定义、能在 `class Parser` 内提取 `parse`，并且不会提取 `class Other` 内的同名方法。

```ts
test('locates a qualified C++ method defined outside its class', () => {
  const result = extractFunctionSnippet('Result Parser::parse() { return {}; }', 'src/parser.cpp', 'Parser::parse');
  assert.match(result?.code || '', /Parser::parse/);
});

test('locates a qualified method defined inline in the matching class only', () => {
  const source = 'class Other { int parse() { return 0; } };\nclass Parser { int parse() { return 1; } };';
  const result = extractFunctionSnippet(source, 'src/parser.hpp', 'Parser::parse');
  assert.match(result?.code || '', /return 1/);
  assert.doesNotMatch(result?.code || '', /return 0/);
});
```

- [x] **步骤 2：运行测试验证失败**

运行：`node --import tsx --test tests/functionLocator.test.ts`
预期：类内联限定名用例 FAIL，因为现有模式直接转义完整名称。

- [x] **步骤 3：实现最少定位逻辑**

增加 `parseQualifiedFunctionName()`，识别最后一个 `::` 或 `.`；完整限定定义先使用完整名称匹配；若存在 owner，则扫描匹配名称的 `class|struct|interface` 花括号范围，并仅在该范围内用短名称调用现有提取器。返回的 `functionName` 保持原始限定名。

- [x] **步骤 4：运行测试验证通过**

运行：`node --import tsx --test tests/functionLocator.test.ts`
预期：全部 PASS。

### 任务 2：缓存键与递归缓存复用

**文件：**
- 创建：`src/utils/functionAnalysisCache.ts`
- 创建：`tests/functionAnalysisCache.test.ts`
- 修改：`src/utils/recursiveAnalysis.ts`
- 修改：`tests/recursiveAnalysis.test.ts`

- [x] **步骤 1：编写缓存键失败测试**

```ts
test('cache key changes with branch or function source', () => {
  const base = { branch: 'main', filePath: 'src/a.cpp', functionName: 'Parser::parse', code: 'return 1;' };
  assert.equal(createFunctionAnalysisCacheKey(base), createFunctionAnalysisCacheKey({ ...base }));
  assert.notEqual(createFunctionAnalysisCacheKey(base), createFunctionAnalysisCacheKey({ ...base, code: 'return 2;' }));
  assert.notEqual(createFunctionAnalysisCacheKey(base), createFunctionAnalysisCacheKey({ ...base, branch: 'dev' }));
});
```

- [x] **步骤 2：运行并确认 RED**

运行：`node --import tsx --test tests/functionAnalysisCache.test.ts`
预期：FAIL，模块不存在。

- [x] **步骤 3：实现稳定缓存键**

使用 FNV-1a 32 位哈希生成源码哈希；路径、分支和函数名统一斜杠与小写后组成可读缓存键，不引入新依赖。

- [x] **步骤 4：编写递归缓存失败测试**

向 `RecursiveAnalysisInput` 注入 `getCachedAnalysis`、`setCachedAnalysis`、`onCacheEvent`。测试第一次未命中调用 `analyze` 并写缓存，第二次命中时 `analyze` 调用数不增加，缓存子节点仍进入递归队列。

- [x] **步骤 5：运行并确认 RED**

运行：`node --import tsx --test tests/recursiveAnalysis.test.ts`
预期：FAIL，因为递归输入尚无缓存回调。

- [x] **步骤 6：实现缓存调度**

定位后先构造缓存上下文并查询；命中使用缓存的 `SubFunctionItem[]`，未命中调用 `analyze` 后保存。两条路径都调用 `normalizeChildren` 并保持深度、循环和去重规则。

- [x] **步骤 7：运行并确认 GREEN**

运行：`node --import tsx --test tests/functionAnalysisCache.test.ts tests/recursiveAnalysis.test.ts`
预期：全部 PASS。

### 任务 3：AI 核心流程提示词

**文件：**
- 创建：`src/utils/subFunctionPrompt.ts`
- 创建：`tests/subFunctionPrompt.test.ts`
- 修改：`server.ts`

- [x] **步骤 1：编写失败的契约测试**

测试提示词规则包含“核心功能流程”、明确排除数据结构/字符串/日志/getter/setter，并要求 C++ `ClassName::method` 以及其他面向对象语言的类限定名。

- [x] **步骤 2：运行并确认 RED**

运行：`node --import tsx --test tests/subFunctionPrompt.test.ts`
预期：FAIL，提示词规则模块不存在。

- [x] **步骤 3：实现并接入服务端**

导出 `CORE_SUBFUNCTION_RULES` 和 `QUALIFIED_METHOD_RULES`，在 `server.ts` 的 prompt、system instruction 及 Schema 字段描述中复用；保留现有响应 JSON 结构。

- [x] **步骤 4：运行并确认 GREEN**

运行：`node --import tsx --test tests/subFunctionPrompt.test.ts`
预期：全部 PASS。

### 任务 4：React 缓存、日志关联与持久化

**文件：**
- 修改：`src/types.ts`
- 修改：`src/App.tsx`
- 修改：`src/components/WorkLogPanel.tsx`
- 修改：`src/utils/analysisStorage.ts`

- [x] **步骤 1：扩展数据模型**

增加 `FunctionAnalysisCacheEntry`；`SubFunctionAnalysisPayload` 增加 `id`、`functionIdentity`、`cacheStatus: 'hit' | 'miss'`、`cacheKey`；`AnalysisSnapshot` 增加 `functionAnalysisCache`，旧快照加载时默认 `{}`。

- [x] **步骤 2：接入缓存状态**

`App` 用 `useRef` 保持同步缓存视图、用 state 触发快照保存。调用递归调度器时注入查询和写入回调；分支参与缓存键，命中时输出包含缓存创建时间的日志，未命中时输出即将调用 AI 的日志。

- [x] **步骤 3：绑定唯一 payload ID**

每个节点日志 ID 同时写入 `SubFunctionAnalysisPayload.id`。`WorkLogPanel` 先按 `id` 精确匹配 payload，不再按函数名猜测；命中缓存时展示缓存条目保存的原始 AI 请求与响应。

- [x] **步骤 4：保存工程文件**

快照 base、历史恢复和 Markdown 的“完整调用链”区域加入 `functionAnalysisCache`，确保刷新后可继续命中。

- [x] **步骤 5：运行类型检查**

运行：`pnpm.cmd run lint`
预期：退出码 0。

### 任务 5：完整验证

**文件：**
- 验证：所有上述文件

- [x] **步骤 1：运行完整测试**

运行：`pnpm.cmd test`
预期：所有测试 PASS，无失败。

- [x] **步骤 2：运行类型检查和生产构建**

运行：`pnpm.cmd run lint`
运行：`pnpm.cmd build`
预期：两条命令退出码均为 0。

- [x] **步骤 3：逐项审计验收标准**

使用 `rg` 检查提示词规则、缓存日志、payload ID、快照字段与限定名解析入口；核对每条用户需求均有直接代码与测试证据。

> 说明：当前目录不是有效 Git 仓库，因此计划中的频繁 commit 步骤无法执行；不创建替代仓库，也不改动工作区版本控制结构。
