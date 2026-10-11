import {
  AnalysisSnapshot,
  EntryVerificationPayload,
  FileContentState,
  FunctionCallGraph,
  GitHubTreeItem,
  ProjectAIAnalysis,
  RepoInfo,
  SubFunctionAnalysisPayload,
  TreeNode,
  VerifiedEntryResult,
  WorkLogItem,
} from '../types';

export const ANALYSIS_HISTORY_KEY = 'gitscope_analysis_history';
const MAX_HISTORY = 20;

const jsonBlock = (value: unknown) => `\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\`\n`;

export function buildAnalysisMarkdown(snapshot: Omit<AnalysisSnapshot, 'markdown'>): string {
  const { repoInfo, tree, rawItems, codeFiles, branches, currentBranch, aiAnalysis, aiRequest, aiResponse,
    verifiedEntry, entryVerificationPayloads, evaluatedEntries, functionGraph, subFunctionPayloads, functionAnalysisCache, moduleAnalysis, workLogs, selectedFile } = snapshot;
  return `# 项目分析工程文件\n\n- 项目地址：${repoInfo.htmlUrl}\n- 项目名称：${repoInfo.fullName}\n- 保存时间：${snapshot.savedAt}\n- 当前分支：${currentBranch}\n\n## 项目基本信息\n${jsonBlock(repoInfo)}\n\n## 编程语言与技术栈\n${jsonBlock(aiAnalysis)}\n\n## 文件列表\n${jsonBlock({ total: rawItems.length, codeFiles, tree })}\n\n## 完整调用链\n${jsonBlock({ verifiedEntry, functionGraph, subFunctionPayloads, evaluatedEntries })}\n\n## 函数下钻分析缓存\n${jsonBlock(functionAnalysisCache)}\n\n## 函数功能模块分析\n${jsonBlock(moduleAnalysis)}\n\n## Agent 工作日志\n${jsonBlock(workLogs)}\n\n## AI 请求与响应\n### 项目分析请求\n${jsonBlock(aiRequest)}\n### 项目分析响应\n${jsonBlock(aiResponse)}\n### 入口文件校验记录\n${jsonBlock(entryVerificationPayloads)}\n\n## 当前查看文件\n${jsonBlock(selectedFile)}\n\n## 分支列表\n${jsonBlock(branches)}\n`;
}

export function readAnalysisHistory(): AnalysisSnapshot[] {
  try {
    const raw = localStorage.getItem(ANALYSIS_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function saveAnalysisSnapshot(snapshot: AnalysisSnapshot): AnalysisSnapshot[] {
  const history = readAnalysisHistory();
  const next = [snapshot, ...history.filter((item) => item.id !== snapshot.id)].slice(0, MAX_HISTORY);
  try { localStorage.setItem(ANALYSIS_HISTORY_KEY, JSON.stringify(next)); } catch { /* quota/private mode */ }
  return next;
}

export function snapshotId(repoInfo: RepoInfo, branch: string) {
  return `${repoInfo.fullName}@${branch}`;
}
