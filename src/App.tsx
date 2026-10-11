import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Navbar } from './components/Navbar';
import { HomePage } from './components/HomePage';
import { AnalysisPage } from './components/AnalysisPage';
import { TokenModal } from './components/TokenModal';
import {
  RepoInfo,
  TreeNode,
  FileContentState,
  GitHubTreeItem,
  ProjectAIAnalysis,
  WorkLogItem,
  WorkLogType,
  VerifiedEntryResult,
  EntryVerificationPayload,
  EntryFileItem,
  FunctionCallGraph,
  SubFunctionItem,
  SubFunctionAnalysisPayload,
  FunctionModuleAnalysis,
  FunctionAnalysisCacheEntry,
  AnalysisSnapshot,
} from './types';
import {
  parseGitHubUrl,
  fetchRepoInfo,
  fetchRepoTree,
  fetchBranches,
  buildFileTree,
  fetchFileContent,
} from './utils/github';
import {
  filterCodeFiles,
  requestAIAnalysis,
  processContentForEntryAnalysis,
  requestEntryFileVerification,
  requestSubFunctionAnalysis,
  requestAnalysisConfig,
  requestFunctionFileCandidates,
  requestFunctionModuleAnalysis,
} from './utils/ai';
import { buildAnalysisMarkdown, readAnalysisHistory, saveAnalysisSnapshot, snapshotId } from './utils/analysisStorage';
import { locateFunctionDefinition } from './utils/functionDiscovery';
import {
  analyzeFunctionGraphRecursively,
  createFunctionNodeId,
  getFunctionIdentity,
} from './utils/recursiveAnalysis';
import { createFunctionAnalysisCacheKey, hashFunctionSource } from './utils/functionAnalysisCache';

function updateGraphNode(
  items: SubFunctionItem[],
  nodeId: string,
  patch: Partial<SubFunctionItem>
): SubFunctionItem[] {
  return items.map((item) => {
    if (item.id === nodeId) return { ...item, ...patch };
    if (!item.children?.length) return item;
    return { ...item, children: updateGraphNode(item.children, nodeId, patch) };
  });
}

function normalizeInitialSubFunctions(
  items: SubFunctionItem[],
  callerFilePath: string
): SubFunctionItem[] {
  return items.map((item, index) => ({
    ...item,
    id: createFunctionNodeId('root', item.filePath, item.name, index),
    callerFilePath,
    depth: 1,
    status: item.drillDownRecommendation === -1 ? 'skipped' : 'idle',
    stopReason:
      item.drillDownRecommendation === -1
        ? item.drillDownReason || 'AI 研判为非核心或无需继续下钻'
        : undefined,
    children: [],
  }));
}

function flattenFunctionNodes(items: SubFunctionItem[]): SubFunctionItem[] {
  return items.flatMap((item) => [item, ...flattenFunctionNodes(item.children || [])]);
}

function applyModuleAssignments(
  items: SubFunctionItem[],
  modules: FunctionModuleAnalysis['modules']
): SubFunctionItem[] {
  const assignments = new Map<string, string>();
  for (const module of modules) for (const nodeId of module.nodeIds) assignments.set(nodeId, module.id);
  return items.map((item) => ({
    ...item,
    moduleId: assignments.get(item.id),
    children: applyModuleAssignments(item.children || [], modules),
  }));
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<'home' | 'analysis'>('home');
  const [currentUrl, setCurrentUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Repository Data
  const [repoInfo, setRepoInfo] = useState<RepoInfo | null>(null);
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [rawItems, setRawItems] = useState<GitHubTreeItem[]>([]);
  const [codeFiles, setCodeFiles] = useState<string[]>([]);
  const [branches, setBranches] = useState<string[]>([]);
  const [currentBranch, setCurrentBranch] = useState<string>('main');

  // AI Analysis State
  const [aiAnalysis, setAiAnalysis] = useState<ProjectAIAnalysis | null>(null);
  const [aiRequest, setAiRequest] = useState<any>(null);
  const [aiResponse, setAiResponse] = useState<any>(null);
  const [isAnalyzingAI, setIsAnalyzingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Project Entry Verification States
  const [verifiedEntry, setVerifiedEntry] = useState<VerifiedEntryResult | null>(null);
  const [isVerifyingEntry, setIsVerifyingEntry] = useState(false);
  const [verifyingFilePath, setVerifyingFilePath] = useState<string | null>(null);
  const [entryVerificationPayloads, setEntryVerificationPayloads] = useState<EntryVerificationPayload[]>([]);
  const [evaluatedEntries, setEvaluatedEntries] = useState<Record<string, VerifiedEntryResult>>({});

  // Sub-Function Topology / Panorama Graph States (关键子函数拓扑全景图)
  const [functionGraph, setFunctionGraph] = useState<FunctionCallGraph | null>(null);
  const [isAnalyzingSubFunctions, setIsAnalyzingSubFunctions] = useState(false);
  const [subFunctionPayloads, setSubFunctionPayloads] = useState<SubFunctionAnalysisPayload[]>([]);
  const [functionAnalysisCache, setFunctionAnalysisCache] = useState<Record<string, FunctionAnalysisCacheEntry>>({});
  const functionAnalysisCacheRef = useRef<Record<string, FunctionAnalysisCacheEntry>>({});
  const [moduleAnalysis, setModuleAnalysis] = useState<FunctionModuleAnalysis | null>(null);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [subFunctionError, setSubFunctionError] = useState<string | null>(null);

  // Work Log State
  const [workLogs, setWorkLogs] = useState<WorkLogItem[]>([]);

  // File Content State
  const [selectedFile, setSelectedFile] = useState<FileContentState | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);

  // GitHub Token Storage
  const [token, setToken] = useState<string>(() => {
    try {
      return localStorage.getItem('gitscope_github_token') || '';
    } catch {
      return '';
    }
  });

  // Recent Repositories History
  const [recentRepos, setRecentRepos] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('gitscope_recent_repos');
      return saved ? JSON.parse(saved) : ['facebook/react', 'vuejs/core', 'expressjs/express'];
    } catch {
      return ['facebook/react', 'vuejs/core', 'expressjs/express'];
    }
  });
  const [analysisHistory, setAnalysisHistory] = useState<AnalysisSnapshot[]>(() => readAnalysisHistory());

  // Token Modal
  const [isTokenModalOpen, setIsTokenModalOpen] = useState(false);

  // Keep a complete, readable project engineering file in LocalStorage.
  useEffect(() => {
    if (!repoInfo || !currentUrl || isLoading) return;
    const base = {
      id: snapshotId(repoInfo, currentBranch), savedAt: new Date().toISOString(), currentUrl,
      repoInfo, tree, rawItems, codeFiles, branches, currentBranch, aiAnalysis, aiRequest, aiResponse,
      verifiedEntry, entryVerificationPayloads, evaluatedEntries, functionGraph, subFunctionPayloads, functionAnalysisCache, moduleAnalysis, workLogs, selectedFile,
    };
    const snapshot: AnalysisSnapshot = { ...base, markdown: buildAnalysisMarkdown(base) };
    setAnalysisHistory(saveAnalysisSnapshot(snapshot));
  }, [repoInfo, currentUrl, isLoading, tree, rawItems, codeFiles, branches, currentBranch, aiAnalysis, aiRequest, aiResponse,
    verifiedEntry, entryVerificationPayloads, evaluatedEntries, functionGraph, subFunctionPayloads, functionAnalysisCache, moduleAnalysis, workLogs, selectedFile]);

  const handleLoadHistory = useCallback((snapshot: AnalysisSnapshot) => {
    setCurrentUrl(snapshot.currentUrl);
    setRepoInfo(snapshot.repoInfo);
    setTree(snapshot.tree || []);
    setRawItems(snapshot.rawItems || []);
    setCodeFiles(snapshot.codeFiles || []);
    setBranches(snapshot.branches || [snapshot.currentBranch]);
    setCurrentBranch(snapshot.currentBranch);
    setAiAnalysis(snapshot.aiAnalysis || null);
    setAiRequest(snapshot.aiRequest || null);
    setAiResponse(snapshot.aiResponse || null);
    setVerifiedEntry(snapshot.verifiedEntry || null);
    setEntryVerificationPayloads(snapshot.entryVerificationPayloads || []);
    setEvaluatedEntries(snapshot.evaluatedEntries || {});
    setFunctionGraph(snapshot.functionGraph || null);
    setSubFunctionPayloads(snapshot.subFunctionPayloads || []);
    const restoredCache = snapshot.functionAnalysisCache || {};
    functionAnalysisCacheRef.current = restoredCache;
    setFunctionAnalysisCache(restoredCache);
    setModuleAnalysis(snapshot.moduleAnalysis || null);
    setSelectedModuleId(null);
    setWorkLogs(snapshot.workLogs || []);
    setSelectedFile(snapshot.selectedFile || null);
    setError(null);
    setAiError(null);
    setIsLoading(false);
    setCurrentPage('analysis');
  }, []);

  // Persist token
  const handleTokenChange = useCallback((newToken: string) => {
    setToken(newToken);
    try {
      if (newToken) {
        localStorage.setItem('gitscope_github_token', newToken);
      } else {
        localStorage.removeItem('gitscope_github_token');
      }
    } catch {
      // ignore
    }
  }, []);

  // Save to recent repos list
  const addRecentRepo = useCallback((fullName: string) => {
    setRecentRepos((prev) => {
      const filtered = prev.filter((r) => r.toLowerCase() !== fullName.toLowerCase());
      const updated = [fullName, ...filtered].slice(0, 8);
      try {
        localStorage.setItem('gitscope_recent_repos', JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  }, []);

  // Fetch File Content
  const handleSelectFile = useCallback(
    async (node: TreeNode) => {
      if (node.type !== 'blob' || !repoInfo) return;

      setSelectedFile({
        path: node.path,
        content: '',
        size: node.size,
        sha: node.sha,
        loading: true,
        error: null,
      });
      setIsLoadingFile(true);

      try {
        const res = await fetchFileContent(
          repoInfo.owner,
          repoInfo.name,
          currentBranch,
          node.path,
          token
        );

        setSelectedFile({
          path: node.path,
          content: res.content,
          size: node.size,
          sha: node.sha,
          isBinary: res.isBinary,
          isImage: res.isImage,
          imageUrl: res.imageUrl,
          loading: false,
          error: null,
        });
      } catch (err) {
        setSelectedFile({
          path: node.path,
          content: '',
          size: node.size,
          sha: node.sha,
          loading: false,
          error: err instanceof Error ? err.message : '获取文件内容失败',
        });
      } finally {
        setIsLoadingFile(false);
      }
    },
    [repoInfo, currentBranch, token]
  );

  // Work Log Helper
  const getLogTimestamp = () => new Date().toTimeString().slice(0, 8);

  const updateOrAddLog = useCallback(
    (
      id: string,
      type: WorkLogType,
      title: string,
      status: 'pending' | 'success' | 'warning' | 'error',
      summary: string,
      details?: Record<string, any>
    ) => {
      setWorkLogs((prev) => {
        const existingIndex = prev.findIndex((item) => item.id === id);
        const newEntry: WorkLogItem = {
          id,
          time: getLogTimestamp(),
          type,
          title,
          status,
          summary,
          details,
        };
        if (existingIndex >= 0) {
          const updated = [...prev];
          updated[existingIndex] = newEntry;
          return updated;
        }
        return [...prev, newEntry];
      });
    },
    []
  );

  // Select file by path (e.g. from AI Entry Files recommendations or verified entry)
  const handleSelectFileByPath = useCallback(
    (filePath: string) => {
      if (!repoInfo) return;
      const foundItem = rawItems.find((it) => it.path === filePath);
      const node: TreeNode = {
        id: filePath,
        path: filePath,
        name: filePath.split('/').pop() || filePath,
        type: 'blob',
        size: foundItem?.size,
        sha: foundItem?.sha,
        level: filePath.split('/').length - 1,
      };
      handleSelectFile(node);
    },
    [repoInfo, rawItems, handleSelectFile]
  );

  const runRecursiveSubFunctionAnalysis = useCallback(
    async (params: {
      initialNodes: SubFunctionItem[];
      owner: string;
      repo: string;
      branch: string;
      repoUrl: string;
      description: string;
      primaryLanguage: string;
      entryFilePath: string;
      entryFileContent?: string;
      currentToken?: string;
    }) => {
      const sourceCache = new Map<string, string>();
      if (params.entryFileContent !== undefined) {
        sourceCache.set(params.entryFilePath, params.entryFileContent);
      }

      const getSource = async (filePath: string): Promise<string> => {
        const cached = sourceCache.get(filePath);
        if (cached !== undefined) return cached;
        const file = await fetchFileContent(
          params.owner,
          params.repo,
          params.branch,
          filePath,
          params.currentToken || token
        );
        if (file.isBinary || file.isImage) {
          throw new Error(`文件 ${filePath} 为二进制或图片，无法分析`);
        }
        sourceCache.set(filePath, file.content);
        return file.content;
      };

      const config = await requestAnalysisConfig().catch(() => ({
        functionAnalysisMaxDepth: 2,
      }));

      let completedNodes = params.initialNodes;
      await analyzeFunctionGraphRecursively({
        rootId: 'root',
        initialNodes: params.initialNodes,
        maxDepth: config.functionAnalysisMaxDepth,
        locate: async (node) => {
          const callerFilePath = node.callerFilePath || params.entryFilePath;
          updateOrAddLog(
            `log-drilldown-${node.id}`,
            'subfunction_analysis',
            `定位函数定义: ${node.name}()`,
            'pending',
            `正在按同文件、AI 候选文件、项目正则搜索三个阶段定位【${node.name}()】。`
          );
          const located = await locateFunctionDefinition({
            functionName: node.name,
            parentFilePath: callerFilePath,
            parentFileContent: await getSource(callerFilePath),
            projectFiles: codeFiles,
            getFileContent: getSource,
            getAiCandidates: async () => {
              try {
                const candidateResult = await requestFunctionFileCandidates({
                  functionName: node.name,
                  parentFilePath: callerFilePath,
                  primaryLanguage: params.primaryLanguage,
                  projectFiles: codeFiles,
                });
                updateOrAddLog(
                  `log-location-ai-${node.id}`,
                  'subfunction_analysis',
                  `AI 文件候选: ${node.name}()`,
                  'success',
                  `AI 返回 ${candidateResult.candidates.length} 个候选文件，正在使用正则表达式逐个验证。`,
                  {
                    candidates: candidateResult.candidates,
                    aiRequest: candidateResult.aiRequest,
                    aiResponse: candidateResult.aiResponse,
                  }
                );
                return candidateResult.candidates;
              } catch (error) {
                updateOrAddLog(
                  `log-location-ai-${node.id}`,
                  'subfunction_analysis',
                  `AI 文件候选失败: ${node.name}()`,
                  'warning',
                  `${error instanceof Error ? error.message : 'AI 候选定位失败'}，继续执行项目正则搜索。`
                );
                throw error;
              }
            },
          });
          if (!located) {
            updateOrAddLog(
              `log-drilldown-${node.id}`,
              'subfunction_analysis',
              `停止下钻: ${node.name}()`,
              'warning',
              `三个定位阶段均未找到【${node.name}()】的项目内函数定义。`
            );
          }
          return located;
        },
        analyze: async (node, located) => {
          const payloadId = `log-drilldown-${node.id}`;
          const cacheKey = createFunctionAnalysisCacheKey({
            branch: params.branch,
            filePath: located.filePath,
            functionName: node.name,
            code: located.code,
          });
          updateOrAddLog(
            payloadId,
            'subfunction_analysis',
            `递归分析: ${node.name}()`,
            'pending',
            `已在【${located.filePath}:${located.startLine}-${located.endLine}】定位函数，正在分析该函数代码片段。`
          );
          const result = await requestSubFunctionAnalysis({
            repoUrl: params.repoUrl,
            description: params.description,
            primaryLanguage: params.primaryLanguage,
            parentFunction: {
              name: node.name,
              filePath: located.filePath,
              description: node.description,
            },
            filePath: located.filePath,
            fileContent: located.code,
            projectFiles: codeFiles,
          });
          const payloadItem: SubFunctionAnalysisPayload = {
            id: payloadId,
            parentFunction: node.name,
            filePath: located.filePath,
            result: result.data,
            aiRequest: result.aiRequest,
            aiResponse: result.aiResponse,
            timestamp: getLogTimestamp(),
            functionIdentity: getFunctionIdentity(located.filePath, node.name),
            cacheStatus: 'miss',
            cacheKey,
          };
          setSubFunctionPayloads((prev) => [...prev.filter((item) => item.id !== payloadId), payloadItem]);
          updateOrAddLog(
            `log-drilldown-${node.id}`,
            'subfunction_analysis',
            `递归分析完成: ${node.name}()`,
            'success',
            `已从函数片段识别 ${result.data.subFunctions.length} 个直接关键子函数。`
          );
          return {
            children: result.data.subFunctions,
            aiRequest: result.aiRequest,
            aiResponse: result.aiResponse,
          };
        },
        getCachedAnalysis: (node, located) => {
          const key = createFunctionAnalysisCacheKey({
            branch: params.branch,
            filePath: located.filePath,
            functionName: node.name,
            code: located.code,
          });
          const entry = functionAnalysisCacheRef.current[key];
          return entry && Array.isArray(entry.result?.subFunctions) ? {
            children: entry.result.subFunctions,
            aiRequest: entry.aiRequest,
            aiResponse: entry.aiResponse,
          } : null;
        },
        setCachedAnalysis: (node, located, result) => {
          const key = createFunctionAnalysisCacheKey({
            branch: params.branch,
            filePath: located.filePath,
            functionName: node.name,
            code: located.code,
          });
          const entry: FunctionAnalysisCacheEntry = {
            key,
            branch: params.branch,
            filePath: located.filePath,
            functionName: node.name,
            codeHash: hashFunctionSource(located.code),
            result: {
              parentFunction: {
                name: node.name,
                filePath: located.filePath,
                description: node.description,
              },
              subFunctions: result.children,
            },
            aiRequest: result.aiRequest || null,
            aiResponse: result.aiResponse || null,
            createdAt: new Date().toISOString(),
          };
          const next = { ...functionAnalysisCacheRef.current, [key]: entry };
          functionAnalysisCacheRef.current = next;
          setFunctionAnalysisCache(next);
        },
        onCacheEvent: (node, located, status) => {
          const payloadId = `log-drilldown-${node.id}`;
          const cacheKey = createFunctionAnalysisCacheKey({
            branch: params.branch,
            filePath: located.filePath,
            functionName: node.name,
            code: located.code,
          });
          if (status === 'miss') {
            updateOrAddLog(payloadId, 'subfunction_analysis', `缓存未命中: ${node.name}()`, 'pending', '未找到相同函数代码的分析缓存，即将调用 AI。', { cacheStatus: status, cacheKey });
            return;
          }
          const entry = functionAnalysisCacheRef.current[cacheKey];
          if (!entry) return;
          const payloadItem: SubFunctionAnalysisPayload = {
            id: payloadId,
            parentFunction: node.name,
            filePath: located.filePath,
            result: entry.result,
            aiRequest: entry.aiRequest,
            aiResponse: entry.aiResponse,
            timestamp: getLogTimestamp(),
            functionIdentity: getFunctionIdentity(located.filePath, node.name),
            cacheStatus: 'hit',
            cacheKey,
          };
          setSubFunctionPayloads((prev) => [...prev.filter((item) => item.id !== payloadId), payloadItem]);
          updateOrAddLog(payloadId, 'subfunction_analysis', `缓存命中: ${node.name}()`, 'success', `已复用 ${entry.createdAt} 保存的下钻结果，本次未调用 AI。`, { cacheStatus: status, cacheKey, cachedAt: entry.createdAt });
        },
        onNodeUpdate: (nodeId, patch) => {
          completedNodes = updateGraphNode(completedNodes, nodeId, patch);
          setFunctionGraph((previous) => previous
            ? { ...previous, subFunctions: updateGraphNode(previous.subFunctions, nodeId, patch) }
            : null
          );
          if (patch.status === 'error' || patch.status === 'skipped') {
            updateOrAddLog(
              `log-drilldown-${nodeId}`,
              'subfunction_analysis',
              patch.status === 'error' ? '递归下钻失败' : '递归下钻停止',
              patch.status === 'error' ? 'error' : 'warning',
              patch.stopReason || '下钻已停止。'
            );
          }
        },
      });
      return completedNodes;
    },
    [codeFiles, token, updateOrAddLog]
  );

  const runFunctionModuleAnalysis = useCallback(async (graph: FunctionCallGraph, context: {
    repoUrl: string;
    description: string;
    primaryLanguage: string;
    techStack: unknown;
  }) => {
    const nodes = [
      { id: 'root', name: graph.parentFunction.name, description: graph.parentFunction.description, filePath: graph.parentFunction.filePath },
      ...flattenFunctionNodes(graph.subFunctions).map((node) => ({
        id: node.id, name: node.name, description: node.description, filePath: node.filePath,
      })),
    ];
    updateOrAddLog('log-module-analysis', 'module_analysis', '功能模块划分', 'pending', `正在对 ${nodes.length} 个函数节点进行整体模块归类...`);
    try {
      const response = await requestFunctionModuleAnalysis({
        repoUrl: context.repoUrl,
        description: context.description,
        primaryLanguage: context.primaryLanguage,
        techStack: context.techStack,
        nodes,
      });
      const result: FunctionModuleAnalysis = {
        modules: response.data.modules,
        aiRequest: response.aiRequest,
        aiResponse: response.aiResponse,
        timestamp: getLogTimestamp(),
      };
      setModuleAnalysis(result);
      setFunctionGraph((previous) => previous ? {
        ...previous,
        parentFunction: { ...previous.parentFunction, moduleId: result.modules.find((module) => module.nodeIds.includes('root'))?.id },
        subFunctions: applyModuleAssignments(previous.subFunctions, result.modules),
      } : previous);
      updateOrAddLog('log-module-analysis', 'module_analysis', '功能模块划分完成', 'success', `已将 ${nodes.length} 个函数节点划分为 ${result.modules.length} 个功能模块。`);
    } catch (error) {
      const message = error instanceof Error ? error.message : '模块分析失败';
      updateOrAddLog('log-module-analysis', 'module_analysis', '功能模块划分失败', 'error', `${message}。函数全景图仍可继续使用。`);
    }
  }, [updateOrAddLog]);

  // Trigger Sub-Function Analysis (入口关键子函数识别与全景拓扑推演)
  const triggerSubFunctionAnalysis = useCallback(
    async (
      owner: string,
      repo: string,
      branch: string,
      repoUrl: string,
      description: string,
      primaryLanguage: string,
      techStack: unknown,
      entryResult: VerifiedEntryResult,
      content?: string,
      currentToken?: string
    ) => {
      setIsAnalyzingSubFunctions(true);
      setSubFunctionError(null);
      setModuleAnalysis(null);
      setSelectedModuleId(null);

      const targetFunc = entryResult.keySymbols?.[0] || 'main';
      const filePath = entryResult.filePath;
      const logId = `log-subfunc-${filePath.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

      updateOrAddLog(
        logId,
        'subfunction_analysis',
        `关键子函数识别与调用拓扑: ${filePath}`,
        'pending',
        `正在对入口【${filePath}】的入口函数【${targetFunc}()】执行关键子函数调用识别（最多20个），研判下钻价值与可能定义文件...`
      );

      try {
        let fileContent = content;
        if (!fileContent) {
          const fileRes = await fetchFileContent(owner, repo, branch, filePath, currentToken || token);
          fileContent = fileRes.content;
        }

        const processed = processContentForEntryAnalysis(fileContent);

        const res = await requestSubFunctionAnalysis({
          repoUrl,
          description: description || repoInfo?.description || '开源项目',
          primaryLanguage: primaryLanguage || repoInfo?.language || '未知',
          parentFunction: {
            name: targetFunc,
            filePath,
            description: entryResult.reason || '项目主入口函数',
          },
          filePath,
          fileContent: processed.processedContent,
          projectFiles: codeFiles,
        });

        const initialNodes = normalizeInitialSubFunctions(res.data.subFunctions, filePath);
        const normalizedGraph = { ...res.data, subFunctions: initialNodes };
        setFunctionGraph(normalizedGraph);

        const payloadItem: SubFunctionAnalysisPayload = {
          id: logId,
          parentFunction: res.data.parentFunction.name,
          filePath: res.data.parentFunction.filePath,
          result: normalizedGraph,
          aiRequest: res.aiRequest,
          aiResponse: res.aiResponse,
          timestamp: getLogTimestamp(),
          functionIdentity: getFunctionIdentity(res.data.parentFunction.filePath, res.data.parentFunction.name),
          cacheStatus: 'miss',
        };
        setSubFunctionPayloads((prev) => [...prev.filter((item) => item.id !== logId), payloadItem]);

        const totalSubs = res.data.subFunctions.length;
        const drillDownSubs = res.data.subFunctions.filter((f) => f.drillDownRecommendation === 1).length;

        updateOrAddLog(
          logId,
          'subfunction_analysis',
          `关键子函数识别: ${res.data.parentFunction.name}()`,
          'success',
          `成功识别主函数【${res.data.parentFunction.name}()】调用的 ${totalSubs} 个关键子函数。其中 ${drillDownSubs} 个子函数建议进一步下钻，全景图面板已完成树状拓扑渲染。`
        );

        const completedNodes = await runRecursiveSubFunctionAnalysis({
          initialNodes,
          owner,
          repo,
          branch,
          repoUrl,
          description: description || repoInfo?.description || '开源项目',
          primaryLanguage: primaryLanguage || repoInfo?.language || '未知',
          entryFilePath: filePath,
          entryFileContent: fileContent,
          currentToken,
        });
        await runFunctionModuleAnalysis(
          { ...normalizedGraph, subFunctions: completedNodes },
          { repoUrl, description, primaryLanguage, techStack }
        );
      } catch (err) {
        console.error('Sub-function analysis failed:', err);
        const errMsg = err instanceof Error ? err.message : '关键子函数识别分析失败';
        setSubFunctionError(errMsg);
        updateOrAddLog(
          logId,
          'subfunction_analysis',
          `关键子函数识别: ${filePath}`,
          'error',
          `关键子函数识别执行异常：${errMsg}`
        );
      } finally {
        setIsAnalyzingSubFunctions(false);
      }
    },
    [codeFiles, repoInfo, token, updateOrAddLog, runRecursiveSubFunctionAnalysis, runFunctionModuleAnalysis]
  );

  // Manual retry uses the same constrained recursive pipeline as automatic analysis.
  const handleDrillDownNode = useCallback(
    async (node: SubFunctionItem) => {
      if (!repoInfo) return;
      setIsAnalyzingSubFunctions(true);
      setModuleAnalysis(null);
      setSelectedModuleId(null);
      try {
        const completedNodes = await runRecursiveSubFunctionAnalysis({
          initialNodes: [{ ...node, status: 'idle', stopReason: undefined }],
          owner: repoInfo.owner,
          repo: repoInfo.name,
          branch: currentBranch,
          repoUrl: repoInfo.htmlUrl,
          description: repoInfo.description,
          primaryLanguage: repoInfo.language || '未知',
          entryFilePath: node.callerFilePath || functionGraph?.parentFunction.filePath || node.filePath,
          currentToken: token,
        });
        if (functionGraph && completedNodes[0]) {
          const updatedGraph = {
            ...functionGraph,
            subFunctions: updateGraphNode(functionGraph.subFunctions, node.id, completedNodes[0]),
          };
          await runFunctionModuleAnalysis(updatedGraph, {
            repoUrl: repoInfo.htmlUrl,
            description: repoInfo.description,
            primaryLanguage: aiAnalysis?.primaryLanguage || repoInfo.language || '未知',
            techStack: aiAnalysis?.techStack || [],
          });
        }
      } finally {
        setIsAnalyzingSubFunctions(false);
      }
    },
    [repoInfo, currentBranch, token, functionGraph, aiAnalysis, runRecursiveSubFunctionAnalysis, runFunctionModuleAnalysis]
  );

  // Manual refresh of root sub-function analysis
  const handleRefreshSubFunctions = useCallback(() => {
    if (!repoInfo || !verifiedEntry) return;
    triggerSubFunctionAnalysis(
      repoInfo.owner,
      repoInfo.name,
      currentBranch,
      repoInfo.htmlUrl,
      repoInfo.description,
      repoInfo.language || '未知',
      aiAnalysis?.techStack || [],
      verifiedEntry,
      undefined,
      token
    );
  }, [repoInfo, verifiedEntry, currentBranch, token, aiAnalysis, triggerSubFunctionAnalysis]);

  // Sequentially verify candidate entry files (项目入口深度研判)
  const triggerEntryVerification = useCallback(
    async (
      owner: string,
      repo: string,
      branch: string,
      htmlUrl: string,
      description: string,
      primaryLanguage: string,
      techStack: unknown,
      candidates: EntryFileItem[],
      currentToken?: string
    ) => {
      if (!candidates || candidates.length === 0) {
        updateOrAddLog(
          'log-entry-verify-none',
          'entry_verification',
          '项目主入口研判',
          'warning',
          'AI 架构分析未能在该项目中推断候选主入口文件，跳过源码级入口深度研判。'
        );
        return;
      }

      setIsVerifyingEntry(true);
      setVerifiedEntry(null);
      setVerifyingFilePath(null);
      setEvaluatedEntries({});
      setEntryVerificationPayloads([]);

      let confirmedResult: VerifiedEntryResult | null = null;

      for (let i = 0; i < candidates.length; i++) {
        const candidate = candidates[i];
        const filePath = candidate.path;
        const logId = `log-entry-verify-${filePath.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

        setVerifyingFilePath(filePath);

        updateOrAddLog(
          logId,
          'entry_verification',
          `主入口研判 (${i + 1}/${candidates.length}): ${filePath}`,
          'pending',
          `正在读取文件源码并调用 gemini-3-flash-preview 模型进行真实入口深度研判...`
        );

        try {
          // 1. Fetch file content
          const fileRes = await fetchFileContent(owner, repo, branch, filePath, currentToken);
          if (fileRes.isBinary || fileRes.isImage) {
            updateOrAddLog(
              logId,
              'entry_verification',
              `主入口研判 (${i + 1}/${candidates.length}): ${filePath}`,
              'warning',
              `【${filePath}】为二进制或图片资源文件，已自动排除为主入口。`
            );
            continue;
          }

          // 2. Check line count (<= 4000 lines -> full; > 4000 lines -> head 2000 + tail 2000)
          const processed = processContentForEntryAnalysis(fileRes.content);

          // 3. Send package to AI verification endpoint
          const res = await requestEntryFileVerification({
            repoUrl: htmlUrl,
            description: description || '开源项目',
            primaryLanguage: primaryLanguage || '未知',
            filePath,
            fileContent: processed.processedContent,
            totalLines: processed.totalLines,
            isTruncated: processed.isTruncated,
          });

          const vData = res.data;

          // Record payload for WorkLog JSON inspection
          const payloadItem: EntryVerificationPayload = {
            candidatePath: filePath,
            result: vData,
            aiRequest: res.aiRequest,
            aiResponse: res.aiResponse,
            timestamp: getLogTimestamp(),
          };
          setEntryVerificationPayloads((prev) => [...prev, payloadItem]);
          setEvaluatedEntries((prev) => ({ ...prev, [filePath]: vData }));

          // 4. Analyze AI determination
          if (vData.isEntry) {
            confirmedResult = vData;
            setVerifiedEntry(vData);

            updateOrAddLog(
              logId,
              'entry_verification',
              `主入口研判 (${i + 1}/${candidates.length}): 确认真实主入口`,
              'success',
              `【${filePath}】经 AI 研判确认属于项目的真实主入口（类型: ${vData.entryType}，置信度: ${vData.confidence}）。研判理由：${vData.reason}。已锁定入口，停止研判其余候选文件。`
            );

            // Auto-display this confirmed entry file in the right code panel!
            handleSelectFileByPath(filePath);

            // 自动从确认为主入口的函数开始识别其调用的关键子函数
            triggerSubFunctionAnalysis(
              owner,
              repo,
              branch,
              htmlUrl,
              description,
              primaryLanguage,
              techStack,
              vData,
              fileRes.content,
              currentToken
            );

            // Stop evaluating further candidates
            break;
          } else {
            // Rejected as non-entry
            updateOrAddLog(
              logId,
              'entry_verification',
              `主入口研判 (${i + 1}/${candidates.length}): 排除候选入口`,
              'warning',
              `【${filePath}】研判非真实主入口（定位: ${vData.entryType}）。理由：${vData.reason}。继续研判下一个候选入口...`
            );
          }
        } catch (err) {
          console.error(`Error verifying entry ${filePath}:`, err);
          const errMsg = err instanceof Error ? err.message : '研判请求失败';
          updateOrAddLog(
            logId,
            'entry_verification',
            `主入口研判 (${i + 1}/${candidates.length}): ${filePath}`,
            'error',
            `研判异常：${errMsg}，继续尝试研判下一个候选入口...`
          );
        }
      }

      if (!confirmedResult) {
        updateOrAddLog(
          'log-entry-verify-completed',
          'entry_verification',
          '项目主入口研判结束',
          'warning',
          `全部 ${candidates.length} 个候选文件均已逐一研判完毕，未发现单一主入口（可能为多包 Monorepo、类库组件集或插件集合）。`
        );
      }

      setIsVerifyingEntry(false);
      setVerifyingFilePath(null);
    },
    [updateOrAddLog, handleSelectFileByPath, triggerSubFunctionAnalysis]
  );

  // Trigger AI Structured Analysis
  const triggerAIAnalysis = useCallback(
    async (fullName: string, branchName: string, filesList: string[]) => {
      if (!fullName || filesList.length === 0) return;
      setIsAnalyzingAI(true);
      setAiError(null);

      updateOrAddLog(
        'log-ai-analysis',
        'ai_analysis',
        'AI 分析进行中',
        'pending',
        `正在调用 Gemini 模型对 ${filesList.length.toLocaleString()} 个代码文件进行全栈架构推演...`
      );

      try {
        const result = await requestAIAnalysis(fullName, branchName, filesList);
        setAiAnalysis(result.data);
        setAiRequest(result.aiRequest);
        setAiResponse(result.aiResponse);

        updateOrAddLog(
          'log-ai-analysis',
          'ai_analysis',
          'AI 分析结果',
          'success',
          `AI 分析完成：主要语言【${result.data.primaryLanguage}】，识别技术栈 ${result.data.techStack.length} 项，推断主入口 ${result.data.entryFiles.length} 个（${result.data.entryFiles.map((e) => e.path).slice(0, 2).join(', ')}），项目类型为“${result.data.projectType || '综合工程'}”`
        );

        // Automatically trigger sequential entry verification loop
        if (result.data.entryFiles && result.data.entryFiles.length > 0) {
          const [owner, repo] = fullName.split('/');
          const repoUrl = `https://github.com/${fullName}`;
          triggerEntryVerification(
            owner,
            repo,
            branchName,
            repoUrl,
            repoInfo?.description || '',
            result.data.primaryLanguage,
            result.data.techStack,
            result.data.entryFiles,
            token
          );
        }
      } catch (err) {
        console.error('AI Analysis failed:', err);
        const errMsg = err instanceof Error ? err.message : 'AI 智能分析请求失败，请稍后重试';
        setAiError(errMsg);
        updateOrAddLog(
          'log-ai-analysis',
          'ai_analysis',
          'AI 分析结果',
          'error',
          `AI 分析执行失败：${errMsg}`
        );
      } finally {
        setIsAnalyzingAI(false);
      }
    },
    [updateOrAddLog, repoInfo, token, triggerEntryVerification]
  );

  // Analyze Repository
  const handleAnalyze = useCallback(
    async (targetUrl?: string) => {
      const urlToTest = targetUrl || currentUrl;
      const parsed = parseGitHubUrl(urlToTest);

      if (!parsed.valid || !parsed.owner || !parsed.repo) {
        setError(parsed.error || '请输入有效的 GitHub 项目链接');
        return;
      }

      const { owner, repo } = parsed;
      setIsLoading(true);
      setError(null);
      setAiAnalysis(null);
      setAiRequest(null);
      setAiResponse(null);
      setAiError(null);
      setVerifiedEntry(null);
      setIsVerifyingEntry(false);
      setVerifyingFilePath(null);
      setEntryVerificationPayloads([]);
      setEvaluatedEntries({});
      setFunctionGraph(null);
      setIsAnalyzingSubFunctions(false);
      setSubFunctionPayloads([]);
      if (repoInfo?.fullName !== `${owner}/${repo}`) {
        functionAnalysisCacheRef.current = {};
        setFunctionAnalysisCache({});
      }
      setModuleAnalysis(null);
      setSelectedModuleId(null);
      setSubFunctionError(null);
      setCurrentUrl(urlToTest);
      setCurrentPage('analysis');
      setSelectedFile(null);

      // Initialize Work Logs with GitHub check
      setWorkLogs([
        {
          id: 'log-github-check',
          time: getLogTimestamp(),
          type: 'github_check',
          title: 'GitHub 仓库校验',
          status: 'pending',
          summary: `正在校验目标仓库 ${owner}/${repo} 的地址有效性与访问权限...`,
        },
      ]);

      try {
        // 1. Fetch Repo Details
        const info = await fetchRepoInfo(owner, repo, token);
        setRepoInfo(info);
        setCurrentBranch(info.defaultBranch);
        addRecentRepo(info.fullName);

        updateOrAddLog(
          'log-github-check',
          'github_check',
          'GitHub 校验结果',
          'success',
          `仓库合法性校验通过：${info.fullName} (${info.isPrivate ? '私有' : '公开'}仓库)，默认分支【${info.defaultBranch}】，获 ${info.stars.toLocaleString()} Stars，API 凭证: ${token ? '已配置 (5,000次/h)' : '未配置 (60次/h)'}`
        );

        // 2. Fetch Branches list in background
        fetchBranches(owner, repo, token).then((bList) => {
          if (bList && bList.length > 0) {
            setBranches(bList);
          } else {
            setBranches([info.defaultBranch]);
          }
        });

        // 3. Fetch Tree
        updateOrAddLog(
          'log-file-count',
          'file_count',
          '文件列表中文件数',
          'pending',
          `正在通过 Git Tree 递归遍历全量文件结构...`
        );

        const { items } = await fetchRepoTree(owner, repo, info.defaultBranch, token);
        setRawItems(items);
        const builtTree = buildFileTree(items);
        setTree(builtTree);

        const totalBlobs = items.filter((item) => item.type === 'blob').length;
        const totalDirs = items.filter((item) => item.type === 'tree').length;

        updateOrAddLog(
          'log-file-count',
          'file_count',
          '文件列表中文件数',
          'success',
          `Git Tree 检索完成：文件列表中共有 ${items.length.toLocaleString()} 个条目（包含文件 ${totalBlobs.toLocaleString()} 个，目录 ${totalDirs.toLocaleString()} 个）`
        );

        // 4. Filter non-code files and initiate AI analysis
        const filteredCodes = filterCodeFiles(items);
        setCodeFiles(filteredCodes);
        const nonCodeCount = totalBlobs - filteredCodes.length;

        updateOrAddLog(
          'log-filter',
          'filter',
          '非代码过滤结果',
          'success',
          `过滤规则执行完成：已排除非代码资源 ${nonCodeCount.toLocaleString()} 个（包含图片/音视频/二进制构件/文档/锁文件等），保留 ${filteredCodes.length.toLocaleString()} 个核心代码与工程配置文件`
        );

        triggerAIAnalysis(info.fullName, info.defaultBranch, filteredCodes);

        // 5. Auto select an initial file for instant preview (e.g. README.md or package.json)
        const readmeNode = items.find(
          (item) =>
            item.type === 'blob' &&
            ['readme.md', 'readme', 'package.json', 'index.ts', 'index.js', 'src/index.ts', 'src/app.tsx'].includes(
              item.path.toLowerCase()
            )
        );

        if (readmeNode) {
          handleSelectFile({
            id: readmeNode.path,
            path: readmeNode.path,
            name: readmeNode.path.split('/').pop() || readmeNode.path,
            type: 'blob',
            size: readmeNode.size,
            sha: readmeNode.sha,
            level: 0,
          });
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : '分析项目失败，请稍后重试';
        setError(errMsg);
        updateOrAddLog(
          'log-github-check',
          'github_check',
          'GitHub 校验结果',
          'error',
          `GitHub 校验或拉取失败：${errMsg}`
        );
      } finally {
        setIsLoading(false);
      }
    },
    [currentUrl, token, repoInfo, addRecentRepo, handleSelectFile, triggerAIAnalysis, updateOrAddLog]
  );

  // Switch Branch
  const handleBranchChange = useCallback(
    async (newBranch: string) => {
      if (!repoInfo || newBranch === currentBranch) return;
      setCurrentBranch(newBranch);
      setIsLoading(true);
      setError(null);
      setSelectedFile(null);
      setVerifiedEntry(null);
      setIsVerifyingEntry(false);
      setVerifyingFilePath(null);
      setEntryVerificationPayloads([]);
      setEvaluatedEntries({});
      setFunctionGraph(null);
      setIsAnalyzingSubFunctions(false);
      setSubFunctionPayloads([]);
      setSubFunctionError(null);

      updateOrAddLog(
        'log-file-count',
        'file_count',
        '文件列表中文件数',
        'pending',
        `正在检索分支【${newBranch}】的文件列表...`
      );

      try {
        const { items } = await fetchRepoTree(repoInfo.owner, repoInfo.name, newBranch, token);
        setRawItems(items);
        const builtTree = buildFileTree(items);
        setTree(builtTree);

        const totalBlobs = items.filter((item) => item.type === 'blob').length;
        const totalDirs = items.filter((item) => item.type === 'tree').length;

        updateOrAddLog(
          'log-file-count',
          'file_count',
          '文件列表中文件数',
          'success',
          `分支【${newBranch}】检索完成：共有 ${items.length.toLocaleString()} 个条目（文件 ${totalBlobs.toLocaleString()} 个，目录 ${totalDirs.toLocaleString()} 个）`
        );

        const filteredCodes = filterCodeFiles(items);
        setCodeFiles(filteredCodes);
        const nonCodeCount = totalBlobs - filteredCodes.length;

        updateOrAddLog(
          'log-filter',
          'filter',
          '非代码过滤结果',
          'success',
          `分支【${newBranch}】过滤完成：已排除非代码资源 ${nonCodeCount.toLocaleString()} 个，保留 ${filteredCodes.length.toLocaleString()} 个代码文件`
        );

        triggerAIAnalysis(repoInfo.fullName, newBranch, filteredCodes);
      } catch (err) {
        setError(err instanceof Error ? err.message : `加载分支 ${newBranch} 失败`);
      } finally {
        setIsLoading(false);
      }
    },
    [repoInfo, currentBranch, token, triggerAIAnalysis, updateOrAddLog]
  );

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-950 text-slate-100 antialiased selection:bg-sky-500/30 selection:text-sky-200">
      {/* Top Navigation */}
      <Navbar
        currentPage={currentPage}
        onNavigateHome={() => setCurrentPage('home')}
        repoInfo={repoInfo}
        hasToken={Boolean(token)}
        onOpenTokenModal={() => setIsTokenModalOpen(true)}
      />

      {/* Main View Area */}
      {currentPage === 'home' ? (
        <HomePage
          onStartAnalysis={(url) => {
            setCurrentUrl(url);
            handleAnalyze(url);
          }}
          isLoading={isLoading}
          recentRepos={recentRepos}
          analysisHistory={analysisHistory}
          onLoadHistory={handleLoadHistory}
        />
      ) : (
        <AnalysisPage
          currentUrl={currentUrl}
          onUrlChange={setCurrentUrl}
          onAnalyze={handleAnalyze}
          isLoading={isLoading}
          error={error}
          repoInfo={repoInfo}
          tree={tree}
          branches={branches}
          currentBranch={currentBranch}
          onBranchChange={handleBranchChange}
          selectedFile={selectedFile}
          onSelectFile={handleSelectFile}
          onSelectFileByPath={handleSelectFileByPath}
          isLoadingFile={isLoadingFile}
          token={token}
          onTokenChange={handleTokenChange}
          recentRepos={recentRepos}
          onSelectRecent={(repo) => {
            setCurrentUrl(repo);
            handleAnalyze(repo);
          }}
          onOpenTokenModal={() => setIsTokenModalOpen(true)}
          aiAnalysis={aiAnalysis}
          isAnalyzingAI={isAnalyzingAI}
          aiError={aiError}
          onRunAIAnalysis={() => {
            if (repoInfo && codeFiles.length > 0) {
              triggerAIAnalysis(repoInfo.fullName, currentBranch, codeFiles);
            }
          }}
          codeFiles={codeFiles}
          codeFilesCount={codeFiles.length}
          workLogs={workLogs}
          aiRequest={aiRequest}
          aiResponse={aiResponse}
          entryPayloads={entryVerificationPayloads}
          subFunctionPayloads={subFunctionPayloads}
          moduleAnalysis={moduleAnalysis}
          selectedModuleId={selectedModuleId}
          onSelectModule={(moduleId) => setSelectedModuleId((current) => current === moduleId ? null : moduleId)}
          verifiedEntry={verifiedEntry}
          isVerifyingEntry={isVerifyingEntry}
          isAnalyzingSubFunctions={isAnalyzingSubFunctions}
          verifyingFilePath={verifyingFilePath}
          evaluatedEntries={evaluatedEntries}
          functionGraph={functionGraph}
          onRefreshSubFunctions={handleRefreshSubFunctions}
          onDrillDownNode={handleDrillDownNode}
        />
      )}

      {/* Token Setup Modal */}
      <TokenModal
        isOpen={isTokenModalOpen}
        onClose={() => setIsTokenModalOpen(false)}
        token={token}
        onSaveToken={handleTokenChange}
      />
    </div>
  );
}
