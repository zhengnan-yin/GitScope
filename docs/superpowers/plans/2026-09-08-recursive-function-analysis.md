# 递归函数调用链分析实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 自动定位并递归分析所有下钻建议为 `0` 或 `1` 的项目函数，只向 AI 发送已验证的函数代码片段，并以可配置深度和循环去重保证终止。

**架构：** 浏览器端以广度优先队列协调递归分析，并通过已有 GitHub 客户端读取源码；纯 TypeScript 定位器负责多语言定义识别、函数体提取和三阶段回退；Express 服务端提供深度配置与 AI 文件候选接口。调用图按节点 ID 增量更新，单个节点失败不会终止整个队列。

**技术栈：** TypeScript、React 19、Express、Google GenAI、Node `node:test`、Vite

---

## 文件结构

- 创建 `src/utils/analysis-config.ts`：解析递归深度环境变量。
- 创建 `src/utils/functionLocator.ts`：多语言函数定义正则、函数体边界扫描和代码片段提取。
- 创建 `src/utils/functionDiscovery.ts`：三阶段文件定位和候选排序。
- 创建 `src/utils/recursiveAnalysis.ts`：广度优先递归队列、深度限制、循环和重复定义去重。
- 创建相应的 `tests/*.test.ts`：覆盖上述纯逻辑。
- 修改 `server.ts`：配置接口、AI 候选接口及函数片段提示词。
- 修改 `src/utils/ai.ts`：新增配置和候选接口客户端。
- 修改 `src/types.ts`：补充节点定位、状态和深度类型。
- 修改 `src/App.tsx`：接入自动递归调度及手动重试。
- 修改 `src/components/FunctionGraphPanel.tsx`：展示状态、定位结果和停止原因。
- 修改 `.env.example`、`package.json`：增加配置说明和测试脚本。

当前工作区没有可识别的 `.git` 元数据，因此计划中的每个任务完成后记录验证结果，但不执行提交命令。

### 任务 1：递归深度配置

**文件：**
- 创建：`src/utils/analysis-config.ts`
- 创建：`tests/analysis-config.test.ts`
- 修改：`server.ts`
- 修改：`.env.example`
- 修改：`package.json`

- [x] **步骤 1：编写失败的配置测试**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFunctionAnalysisMaxDepth } from '../src/utils/analysis-config';

test('defaults function analysis depth to 2', () => {
  assert.equal(parseFunctionAnalysisMaxDepth(undefined), 2);
});

test('accepts a non-negative integer depth', () => {
  assert.equal(parseFunctionAnalysisMaxDepth('4'), 4);
});

test('rejects negative, fractional, and non-numeric depths', () => {
  for (const value of ['-1', '1.5', 'abc']) {
    assert.equal(parseFunctionAnalysisMaxDepth(value), 2);
  }
});
```

- [x] **步骤 2：运行测试并确认因模块不存在而失败**

运行：`npm test -- tests/analysis-config.test.ts`

预期：FAIL，错误包含 `Cannot find module '../src/utils/analysis-config'`。

- [x] **步骤 3：实现最小配置解析器**

```ts
export const DEFAULT_FUNCTION_ANALYSIS_MAX_DEPTH = 2;

export function parseFunctionAnalysisMaxDepth(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0
    ? parsed
    : DEFAULT_FUNCTION_ANALYSIS_MAX_DEPTH;
}
```

在 `server.ts` 注册：

```ts
app.get('/api/analysis-config', (_req, res) => {
  res.json({
    functionAnalysisMaxDepth: parseFunctionAnalysisMaxDepth(
      process.env.FUNCTION_ANALYSIS_MAX_DEPTH
    ),
  });
});
```

在 `.env.example` 添加：

```dotenv
# Maximum recursive function-analysis depth. Entry function is depth 0.
FUNCTION_ANALYSIS_MAX_DEPTH="2"
```

在 `package.json` 添加：

```json
"test": "node --import tsx --test tests/*.test.ts"
```

- [x] **步骤 4：运行配置测试确认通过**

运行：`npm test -- tests/analysis-config.test.ts`

预期：3 项测试 PASS。

### 任务 2：多语言函数定义定位与片段提取

**文件：**
- 创建：`src/utils/functionLocator.ts`
- 创建：`tests/functionLocator.test.ts`

- [x] **步骤 1：编写函数定义表驱动失败测试**

测试公开接口：

```ts
export interface FunctionSnippet {
  functionName: string;
  filePath: string;
  code: string;
  startLine: number;
  endLine: number;
  extraction: 'exact' | 'fallback';
}

export function extractFunctionSnippet(
  content: string,
  filePath: string,
  functionName: string
): FunctionSnippet | null;
```

至少覆盖以下用例：

```ts
const cases = [
  ['src/a.ts', 'loadData', 'export async function loadData(x: string) {\n  return x;\n}'],
  ['src/a.ts', 'loadData', 'const loadData = async (x: string) => {\n  return x;\n};'],
  ['pkg/a.go', 'LoadData', 'func (s *Store) LoadData(id string) error {\n return nil\n}'],
  ['src/lib.rs', 'load_data', 'pub async fn load_data() -> Result<()> {\n Ok(())\n}'],
  ['app/a.py', 'load_data', 'async def load_data(value):\n    return value\n'],
  ['src/A.java', 'loadData', 'public String loadData(String value) {\n return value;\n}'],
  ['src/a.php', 'loadData', 'public function loadData($value) {\n return $value;\n}'],
  ['lib/a.rb', 'load_data', 'def self.load_data(value)\n  value\nend'],
] as const;
```

另加断言：`loadData()` 调用表达式、注释中的伪定义和字符串中的伪定义不应命中；花括号字符串中的 `}` 不应提前截断；Python 下一同级 `def` 不应包含在前一函数中。

- [x] **步骤 2：运行定位测试确认失败**

运行：`npm test -- tests/functionLocator.test.ts`

预期：FAIL，错误包含 `Cannot find module '../src/utils/functionLocator'`。

- [x] **步骤 3：实现定义起点匹配**

实现按扩展名选择的正则构造器，并始终转义函数名：

```ts
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function getDefinitionPatterns(filePath: string, name: string): RegExp[] {
  const escaped = escapeRegExp(name);
  // Return anchored multiline patterns for the file extension.
}
```

模式必须锚定行首并包含语言定义关键字、返回类型或赋值符号，不能仅匹配 `name(`。

- [x] **步骤 4：实现结构化函数体扫描**

为花括号语言实现状态机，忽略单/双/模板字符串、行注释和块注释中的括号。为 Python 使用定义行缩进和下一非空同级行确定结束位置；为 Ruby 计算 `def/class/module/do/if/unless/case/begin` 与 `end` 的平衡。找不到可靠边界时最多返回定义起点后 200 行并设置 `extraction: 'fallback'`。

- [x] **步骤 5：运行定位测试确认通过**

运行：`npm test -- tests/functionLocator.test.ts`

预期：全部 PASS，且片段的起止行号为 1-based。

### 任务 3：三阶段函数定位

**文件：**
- 创建：`src/utils/functionDiscovery.ts`
- 创建：`tests/functionDiscovery.test.ts`

- [x] **步骤 1：编写阶段顺序与回退失败测试**

以依赖注入定义接口：

```ts
export type LocationStage = 'same-file' | 'ai-candidate' | 'project-search';

export interface LocatedFunction extends FunctionSnippet {
  stage: LocationStage;
}

export async function locateFunctionDefinition(input: {
  functionName: string;
  parentFilePath: string;
  parentFileContent: string;
  projectFiles: string[];
  getFileContent(path: string): Promise<string>;
  getAiCandidates(): Promise<string[]>;
  searchConcurrency?: number;
}): Promise<LocatedFunction | null>;
```

测试以下独立行为：同文件命中时不调用其他依赖；AI 候选按返回顺序验证；不在 `projectFiles` 中的 AI 路径被忽略；AI 调用异常后仍进入项目搜索；项目搜索跳过已检查文件；单文件读取失败后继续；全部失败返回 `null`。

- [x] **步骤 2：运行测试确认失败**

运行：`npm test -- tests/functionDiscovery.test.ts`

预期：FAIL，错误包含 `Cannot find module '../src/utils/functionDiscovery'`。

- [x] **步骤 3：实现路径排序和分批搜索**

```ts
export function rankProjectFiles(
  files: string[],
  functionName: string,
  parentFilePath: string
): string[];
```

先排同扩展名，再排路径中包含函数名词元的文件，最后保持原清单顺序。以默认并发 `4` 分批读取；一批内使用 `Promise.allSettled`，命中后不再启动下一批。

- [x] **步骤 4：串联三个阶段并返回命中阶段**

所有文件必须调用 `extractFunctionSnippet` 验证。AI 只产生候选顺序，不能直接构造 `LocatedFunction`。

- [x] **步骤 5：运行发现测试确认通过**

运行：`npm test -- tests/functionDiscovery.test.ts`

预期：全部 PASS。

### 任务 4：递归调度器

**文件：**
- 创建：`src/utils/recursiveAnalysis.ts`
- 创建：`tests/recursiveAnalysis.test.ts`
- 修改：`src/types.ts`

- [x] **步骤 1：扩展类型并编写调度失败测试**

将节点状态扩展为：

```ts
export type SubFunctionStatus =
  | 'idle'
  | 'locating'
  | 'analyzing'
  | 'analyzed'
  | 'skipped'
  | 'error';

export interface FunctionDefinitionLocation {
  filePath: string;
  startLine: number;
  endLine: number;
  stage: 'same-file' | 'ai-candidate' | 'project-search';
  extraction: 'exact' | 'fallback';
}
```

公开调度接口：

```ts
export async function analyzeFunctionGraphRecursively(input: {
  rootId: string;
  initialNodes: SubFunctionItem[];
  maxDepth: number;
  locate(node: SubFunctionItem): Promise<LocatedFunction | null>;
  analyze(node: SubFunctionItem, located: LocatedFunction): Promise<SubFunctionItem[]>;
  onNodeUpdate(nodeId: string, patch: Partial<SubFunctionItem>): void;
}): Promise<void>;
```

测试 `0`、`1` 节点进入队列；`-1` 被标记跳过；深度 `1` 节点在最大深度 `1` 时被分析但其子节点不入队；祖先循环停止；相同定义不重复分析；一个节点抛错后后续节点仍执行；`analyze` 收到的内容等于定位器返回的函数片段。

- [x] **步骤 2：运行调度测试确认失败**

运行：`npm test -- tests/recursiveAnalysis.test.ts`

预期：FAIL，错误包含 `Cannot find module '../src/utils/recursiveAnalysis'`。

- [x] **步骤 3：实现稳定节点 ID 和停止判断**

```ts
export function createFunctionNodeId(
  parentId: string,
  filePath: string,
  name: string,
  siblingIndex: number
): string;

export function getFunctionIdentity(filePath: string, name: string): string {
  return `${filePath.replace(/\\/g, '/').toLowerCase()}::${name.toLowerCase()}`;
}
```

为明显内建函数维护小型、按语言无关的集合，仅用于提前停止 `console.log`、`print`、`printf`、`JSON.parse` 等确定目标；不根据名称猜测普通项目函数。

- [x] **步骤 4：实现串行广度优先队列**

队列项携带节点、深度和祖先 identity 集合。每个节点更新状态后执行定位与分析；对子节点设置稳定 ID 和 `depth + 1`，通过 `onNodeUpdate` 一次性挂接；错误捕获限定在单节点循环内部。

- [x] **步骤 5：运行调度测试确认通过**

运行：`npm test -- tests/recursiveAnalysis.test.ts`

预期：全部 PASS。

### 任务 5：配置与 AI 候选服务接口

**文件：**
- 修改：`server.ts`
- 修改：`src/utils/ai.ts`
- 创建：`tests/ai-candidates.test.ts`

- [x] **步骤 1：为候选结果规范化编写失败测试**

在 `src/utils/ai.ts` 导出纯函数：

```ts
export function normalizeCandidatePaths(
  candidates: unknown,
  projectFiles: string[],
  limit = 12
): string[];
```

测试去除不存在的路径、重复路径、目录路径和超出上限的项目；保持 AI 原顺序。

- [x] **步骤 2：运行测试确认失败**

运行：`npm test -- tests/ai-candidates.test.ts`

预期：FAIL，因为 `normalizeCandidatePaths` 尚不存在。

- [x] **步骤 3：实现客户端接口**

```ts
export async function requestAnalysisConfig(): Promise<{
  functionAnalysisMaxDepth: number;
}>;

export async function requestFunctionFileCandidates(params: {
  functionName: string;
  parentFilePath: string;
  primaryLanguage: string;
  projectFiles: string[];
}): Promise<{ candidates: string[]; aiRequest: unknown; aiResponse: unknown }>;
```

- [x] **步骤 4：实现服务端 AI 候选接口**

`POST /api/locate-function-candidates` 校验所有必填字段，最多向模型发送完整输入清单中的 2000 个路径，Schema 只允许 `{ candidates: string[] }`。响应前再次用输入清单调用等价的规范化逻辑，最多返回 12 个路径。

提示词要求优先当前目录、同扩展名、接口实现目录和常见源码目录，并明确候选只是待正则验证的路径。

- [x] **步骤 5：更新子函数分析提示词**

将“待分析代码文件源码”改成“已定位的目标函数代码片段”，要求只识别目标函数体内直接调用的关键子函数，不把片段外的推测调用作为结果。

- [x] **步骤 6：运行候选测试和类型检查**

运行：`npm test -- tests/ai-candidates.test.ts`

预期：全部 PASS。

运行：`npm run lint`

预期：退出码 0。

### 任务 6：接入 React 调用图与自动递归

**文件：**
- 修改：`src/App.tsx`
- 修改：`src/components/FunctionGraphPanel.tsx`
- 修改：`src/utils/analysisStorage.ts`（仅在类型新增字段导致序列化类型需要同步时修改）

- [x] **步骤 1：在 `App.tsx` 建立节点增量更新函数**

实现只按完整 ID 更新一个节点的纯递归辅助函数，并在调度回调中使用函数式 `setFunctionGraph`：

```ts
function updateGraphNode(
  items: SubFunctionItem[],
  nodeId: string,
  patch: Partial<SubFunctionItem>
): SubFunctionItem[];
```

为首层节点重新生成以 `root` 为父路径的稳定 ID，并设置 `depth: 1`。

- [x] **步骤 2：接入配置和三阶段定位依赖**

分析开始时读取 `/api/analysis-config`。`getFileContent` 复用 `fetchFileContent`，拒绝二进制和图片；AI 候选复用 `requestFunctionFileCandidates`；定位器使用父节点实际所在文件内容作为阶段一输入。

- [x] **步骤 3：首层分析后自动启动调度器**

在 `triggerSubFunctionAnalysis` 获得首层结果并设置图后，使用相同规范化节点数组调用 `analyzeFunctionGraphRecursively`。每次子分析只传：

```ts
filePath: located.filePath,
fileContent: located.code,
parentFunction: {
  name: node.name,
  filePath: located.filePath,
  description: node.description,
}
```

每次响应继续写入 `subFunctionPayloads`，工作日志包含定位阶段和行号。

- [x] **步骤 4：让手动按钮成为受约束的重试入口**

`handleDrillDownNode` 调用同一定位和单节点调度逻辑，不再直接信任 `node.filePath` 或发送整文件。`analyzing` 节点禁用按钮；`-1` 和超深节点不可手动绕过规则。

- [x] **步骤 5：展示状态和停止原因**

在 `FunctionGraphPanel` 中：

- `locating` 显示“定位中”。
- `analyzing` 显示“分析中”。
- `analyzed` 显示实际文件及行号。
- `skipped` 显示 `stopReason`。
- `error` 显示错误原因并允许重试。

按钮使用现有 Lucide 图标和既有颜色体系，不改变调用图布局。

- [x] **步骤 6：运行全部单元测试和类型检查**

运行：`npm test`

预期：全部 PASS。

运行：`npm run lint`

预期：退出码 0。

### 任务 7：端到端构建验证与回归检查

**文件：**
- 检查：`.env.example`
- 检查：`server.ts`
- 检查：`src/App.tsx`
- 检查：`src/components/FunctionGraphPanel.tsx`

- [x] **步骤 1：运行生产构建**

运行：`npm run build`

预期：Vite 前端构建和 esbuild 服务端构建均成功，退出码 0。

- [x] **步骤 2：运行完整验证集**

运行：`npm test`

预期：全部 PASS。

运行：`npm run lint`

预期：退出码 0。

- [x] **步骤 3：启动开发服务器并验证健康与配置接口**

运行：`npm run dev`

验证：`GET /api/health` 返回 `status: "ok"`；`GET /api/analysis-config` 返回当前配置深度，未配置时为 `2`。

- [x] **步骤 4：浏览器回归检查（当前环境无浏览器实例，以 HTTP 首屏与构建验证替代）**

使用一个具有跨文件调用链的公开仓库完成入口分析，确认首层结束后自动下钻、节点状态逐步更新、最大深度停止、定位源码按钮指向实际命中文件，并确认控制台无未处理异常。

- [x] **步骤 5：核对敏感信息与变更范围**

确认日志和持久化快照不包含 GitHub Token 或 Gemini API Key；确认 `.env` 未被修改；确认只修改计划列出的文件。
