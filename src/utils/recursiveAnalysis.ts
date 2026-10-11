import type { LocatedFunction } from './functionDiscovery';
import type { SubFunctionItem } from '../types';

export interface RecursiveAnalysisInput {
  rootId: string;
  initialNodes: SubFunctionItem[];
  maxDepth: number;
  locate(node: SubFunctionItem): Promise<LocatedFunction | null>;
  analyze(
    node: SubFunctionItem,
    located: LocatedFunction
  ): Promise<SubFunctionItem[] | CachedFunctionAnalysis>;
  getCachedAnalysis?(
    node: SubFunctionItem,
    located: LocatedFunction
  ): Promise<CachedFunctionAnalysis | null> | CachedFunctionAnalysis | null;
  setCachedAnalysis?(
    node: SubFunctionItem,
    located: LocatedFunction,
    result: CachedFunctionAnalysis
  ): Promise<void> | void;
  onCacheEvent?(
    node: SubFunctionItem,
    located: LocatedFunction,
    status: 'hit' | 'miss'
  ): void;
  onNodeUpdate(nodeId: string, patch: Partial<SubFunctionItem>): void;
}

export interface CachedFunctionAnalysis {
  children: SubFunctionItem[];
  aiRequest?: unknown;
  aiResponse?: unknown;
}

interface QueueItem {
  node: SubFunctionItem;
  ancestors: Set<string>;
}

const BUILT_IN_FUNCTIONS = new Set([
  'alert',
  'console.debug',
  'console.error',
  'console.info',
  'console.log',
  'console.warn',
  'exit',
  'json.parse',
  'json.stringify',
  'len',
  'malloc',
  'printf',
  'print',
  'sizeof',
]);

function slug(value: string): string {
  return value
    .replace(/\\/g, '/')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'unknown';
}

export function createFunctionNodeId(
  parentId: string,
  filePath: string,
  name: string,
  siblingIndex: number
): string {
  return `${parentId}/${slug(filePath)}/${slug(name)}/${siblingIndex}`;
}

export function getFunctionIdentity(filePath: string, name: string): string {
  return `${filePath.replace(/\\/g, '/').toLowerCase()}::${name.toLowerCase()}`;
}

function isBuiltInFunction(name: string): boolean {
  return BUILT_IN_FUNCTIONS.has(name.trim().toLowerCase());
}

function skippedPatch(stopReason: string): Partial<SubFunctionItem> {
  return { status: 'skipped', stopReason };
}

function normalizeChildren(
  children: SubFunctionItem[],
  parent: SubFunctionItem,
  callerFilePath: string,
  maxDepth: number
): SubFunctionItem[] {
  const depth = (parent.depth ?? 1) + 1;
  return children.map((child, index) => {
    const overDepth = depth > maxDepth;
    const excluded = child.drillDownRecommendation === -1;
    return {
      ...child,
      id: createFunctionNodeId(parent.id, child.filePath, child.name, index),
      callerFilePath,
      depth,
      status: overDepth || excluded ? 'skipped' : 'idle',
      stopReason: overDepth
        ? `已达到最大递归深度 ${maxDepth}`
        : excluded
        ? child.drillDownReason || 'AI 研判为非核心或无需继续下钻'
        : undefined,
      children: child.children || [],
    };
  });
}

export async function analyzeFunctionGraphRecursively(
  input: RecursiveAnalysisInput
): Promise<void> {
  const queue: QueueItem[] = input.initialNodes.map((node) => ({
    node: { ...node, depth: node.depth ?? 1 },
    ancestors: new Set<string>(),
  }));
  const analyzedDefinitions = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    const { node, ancestors } = current;
    const depth = node.depth ?? 1;

    if (node.drillDownRecommendation === -1) {
      input.onNodeUpdate(
        node.id,
        skippedPatch(node.drillDownReason || 'AI 研判为非核心或无需继续下钻')
      );
      continue;
    }
    if (depth > input.maxDepth) {
      input.onNodeUpdate(node.id, skippedPatch(`已达到最大递归深度 ${input.maxDepth}`));
      continue;
    }
    if (isBuiltInFunction(node.name)) {
      input.onNodeUpdate(node.id, skippedPatch('系统或标准库函数无需继续下钻'));
      continue;
    }

    input.onNodeUpdate(node.id, { status: 'locating', stopReason: undefined });

    try {
      const located = await input.locate(node);
      if (!located) {
        input.onNodeUpdate(node.id, skippedPatch('三阶段搜索均未找到函数定义'));
        continue;
      }

      const identity = getFunctionIdentity(located.filePath, node.name);
      const definitionLocation = {
        filePath: located.filePath,
        startLine: located.startLine,
        endLine: located.endLine,
        stage: located.stage,
        extraction: located.extraction,
      } as const;

      if (ancestors.has(identity)) {
        input.onNodeUpdate(node.id, {
          ...skippedPatch('检测到祖先链循环调用'),
          filePath: located.filePath,
          definitionLocation,
        });
        continue;
      }
      const cached = input.getCachedAnalysis
        ? await input.getCachedAnalysis(node, located)
        : null;
      if (cached) {
        input.onCacheEvent?.(node, located, 'hit');
        const children = normalizeChildren(cached.children, node, located.filePath, input.maxDepth);
        input.onNodeUpdate(node.id, {
          status: 'analyzed',
          stopReason: undefined,
          filePath: located.filePath,
          definitionLocation,
          children,
        });
        analyzedDefinitions.add(identity);
        const nextAncestors = new Set(ancestors);
        nextAncestors.add(identity);
        for (const child of children) {
          if (child.status === 'idle') queue.push({ node: child, ancestors: new Set(nextAncestors) });
        }
        continue;
      }
      if (input.getCachedAnalysis) input.onCacheEvent?.(node, located, 'miss');

      if (analyzedDefinitions.has(identity)) {
        input.onNodeUpdate(node.id, {
          ...skippedPatch('该函数定义已分析，跳过重复节点'),
          filePath: located.filePath,
          definitionLocation,
        });
        continue;
      }

      analyzedDefinitions.add(identity);
      input.onNodeUpdate(node.id, {
        status: 'analyzing',
        filePath: located.filePath,
        definitionLocation,
      });

      const analyzed = await input.analyze(node, located);
      const analysisResult: CachedFunctionAnalysis = Array.isArray(analyzed)
        ? { children: analyzed }
        : analyzed;
      await input.setCachedAnalysis?.(node, located, analysisResult);
      const children = normalizeChildren(
        analysisResult.children,
        node,
        located.filePath,
        input.maxDepth
      );
      input.onNodeUpdate(node.id, {
        status: 'analyzed',
        stopReason: undefined,
        filePath: located.filePath,
        definitionLocation,
        children,
      });

      const nextAncestors = new Set(ancestors);
      nextAncestors.add(identity);
      for (const child of children) {
        if (child.status === 'idle') {
          queue.push({ node: child, ancestors: new Set(nextAncestors) });
        }
      }
    } catch (error) {
      input.onNodeUpdate(node.id, {
        status: 'error',
        stopReason: error instanceof Error ? error.message : '下钻分析失败',
      });
    }
  }
}
