import React, { useState } from 'react';
import {
  Search,
  ExternalLink,
  Star,
  GitFork,
  GitBranch,
  Shield,
  Clock,
  HardDrive,
  Key,
  ChevronDown,
  ChevronUp,
  History,
  CheckCircle2,
  AlertCircle,
  FileCode2,
} from 'lucide-react';
import {
  RepoInfo,
  TreeNode,
  ProjectAIAnalysis,
  WorkLogItem,
  VerifiedEntryResult,
  EntryVerificationPayload,
  SubFunctionAnalysisPayload,
  FunctionModuleAnalysis,
} from '../types';
import { formatNumber, formatBytes, parseGitHubUrl } from '../utils/github';
import { AIAnalysisCard } from './AIAnalysisCard';
import { WorkLogPanel } from './WorkLogPanel';

interface LeftPanelProps {
  currentUrl: string;
  onUrlChange: (url: string) => void;
  onAnalyze: (targetUrl?: string) => void;
  isLoading: boolean;
  repoInfo: RepoInfo | null;
  tree: TreeNode[];
  branches: string[];
  currentBranch: string;
  onBranchChange: (branch: string) => void;
  token: string;
  onTokenChange: (token: string) => void;
  recentRepos: string[];
  onSelectRecent: (repoUrl: string) => void;
  aiAnalysis: ProjectAIAnalysis | null;
  isAnalyzingAI: boolean;
  aiError: string | null;
  onRunAIAnalysis: () => void;
  onSelectEntryFile?: (filePath: string) => void;
  onSelectFileByPath?: (filePath: string) => void;
  codeFiles?: string[];
  codeFilesCount?: number;
  workLogs: WorkLogItem[];
  aiRequest: any;
  aiResponse: any;
  entryPayloads?: EntryVerificationPayload[];
  subFunctionPayloads?: SubFunctionAnalysisPayload[];
  moduleAnalysis?: FunctionModuleAnalysis | null;
  selectedModuleId?: string | null;
  onSelectModule?: (moduleId: string) => void;
  verifiedEntry?: VerifiedEntryResult | null;
  isVerifyingEntry?: boolean;
  isAnalyzingSubFunctions?: boolean;
  verifyingFilePath?: string | null;
  evaluatedEntries?: Record<string, VerifiedEntryResult>;
}

export const LeftPanel: React.FC<LeftPanelProps> = ({
  currentUrl,
  onUrlChange,
  onAnalyze,
  isLoading,
  repoInfo,
  tree,
  branches,
  currentBranch,
  onBranchChange,
  token,
  onTokenChange,
  recentRepos,
  onSelectRecent,
  aiAnalysis,
  isAnalyzingAI,
  aiError,
  onRunAIAnalysis,
  onSelectEntryFile,
  onSelectFileByPath,
  codeFiles = [],
  codeFilesCount,
  workLogs,
  aiRequest,
  aiResponse,
  entryPayloads = [],
  subFunctionPayloads = [],
  moduleAnalysis = null,
  selectedModuleId = null,
  onSelectModule,
  verifiedEntry = null,
  isVerifyingEntry = false,
  isAnalyzingSubFunctions = false,
  verifyingFilePath = null,
  evaluatedEntries = {},
}) => {
  const [showTokenSettings, setShowTokenSettings] = useState(false);
  const [tempToken, setTempToken] = useState(token);

  // Validate URL in real-time
  const validation = parseGitHubUrl(currentUrl);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validation.valid && !isLoading) {
      onAnalyze();
    }
  };

  const handleSaveToken = () => {
    onTokenChange(tempToken);
    setShowTokenSettings(false);
  };

  // Calculate file extension statistics for the reserved metrics area
  const fileStats = React.useMemo(() => {
    const extCount: Record<string, number> = {};
    let total = 0;

    function traverse(nodes: TreeNode[]) {
      for (const n of nodes) {
        if (n.type === 'blob') {
          total++;
          const ext = n.name.split('.').pop()?.toLowerCase() || 'other';
          extCount[ext] = (extCount[ext] || 0) + 1;
        } else if (n.children) {
          traverse(n.children);
        }
      }
    }

    traverse(tree);

    // Top 5 extensions
    const topExts = Object.entries(extCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([ext, count]) => ({
        ext,
        count,
        percent: total > 0 ? Math.round((count / total) * 100) : 0,
      }));

    return { total, topExts };
  }, [tree]);

  return (
    <div id="left-control-panel" className="h-full flex flex-col bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      {/* Upper Section: Address Input & Trigger */}
      <div className="shrink-0 p-3.5 bg-slate-900 border-b border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <label htmlFor="repo-input-left" className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-sky-400" />
            <span>GitHub 仓库地址</span>
          </label>

          {/* Quick Token Toggle */}
          <button
            id="btn-toggle-token-config"
            type="button"
            onClick={() => setShowTokenSettings(!showTokenSettings)}
            className={`text-[11px] px-2 py-0.5 rounded border transition flex items-center gap-1 ${
              token
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200 border-slate-700 bg-slate-800/60'
            }`}
            title="配置 GitHub Token 以解除 API 速率限制"
          >
            <Key className="w-3 h-3" />
            <span>{token ? 'Token 已配置' : 'API Token'}</span>
            {showTokenSettings ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {/* Token Drawer */}
        {showTokenSettings && (
          <div className="p-3 bg-slate-950/80 rounded-lg border border-slate-800 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-medium">GitHub Personal Access Token</span>
              {token && (
                <button
                  type="button"
                  onClick={() => {
                    setTempToken('');
                    onTokenChange('');
                  }}
                  className="text-[10px] text-rose-400 hover:underline"
                >
                  清除
                </button>
              )}
            </div>
            <input
              id="github-token-input"
              type="password"
              value={tempToken}
              onChange={(e) => setTempToken(e.target.value)}
              placeholder="ghp_xxxxxxxxxxxx (可选)"
              className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-sky-500"
            />
            <p className="text-[11px] text-slate-500 leading-normal">
              未配置时每小时上限 60 次；配置后提升至 5000 次/小时，仅保存在本地浏览器。
            </p>
            <button
              id="btn-save-token"
              type="button"
              onClick={handleSaveToken}
              className="w-full py-1 bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium rounded transition"
            >
              保存 Token
            </button>
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="space-y-2">
          <div className="relative">
            <input
              id="repo-input-left"
              type="text"
              value={currentUrl}
              onChange={(e) => onUrlChange(e.target.value)}
              placeholder="例如：facebook/react 或完整链接"
              className={`w-full bg-slate-950 border rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none transition ${
                currentUrl.trim()
                  ? validation.valid
                    ? 'border-emerald-500/50 focus:border-emerald-500'
                    : 'border-rose-500/50 focus:border-rose-500'
                  : 'border-slate-700 focus:border-sky-500'
              }`}
            />
            {currentUrl.trim() && (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                {validation.valid ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-400" />
                )}
              </div>
            )}
          </div>

          {/* Validation tip if invalid */}
          {currentUrl.trim() && !validation.valid && (
            <p className="text-[11px] text-rose-400 leading-tight">{validation.error}</p>
          )}

          <button
            id="btn-analyze-left"
            type="submit"
            disabled={!validation.valid || isLoading}
            className={`w-full py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition ${
              !validation.valid || isLoading
                ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50'
                : 'bg-sky-600 hover:bg-sky-500 text-white shadow-sm shadow-sky-600/20 active:scale-[0.99]'
            }`}
          >
            {isLoading ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>正在深度分析...</span>
              </>
            ) : (
              <>
                <Search className="w-3.5 h-3.5" />
                <span>分析项目代码</span>
              </>
            )}
          </button>
        </form>

        {/* Branch Switcher (if branches available) */}
        {branches.length > 0 && (
          <div className="pt-1 flex items-center justify-between text-xs">
            <span className="text-slate-400 flex items-center gap-1">
              <GitBranch className="w-3.5 h-3.5 text-slate-500" />
              <span>分支：</span>
            </span>
            <select
              id="branch-select"
              value={currentBranch}
              onChange={(e) => onBranchChange(e.target.value)}
              className="bg-slate-950 border border-slate-700 text-slate-200 text-xs rounded px-2 py-1 focus:outline-none focus:border-sky-500"
            >
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Scrollable middle/lower area for Repository Info & Extensible Space */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
        {moduleAnalysis && moduleAnalysis.modules.length > 0 && (
          <section className="bg-slate-950/70 border border-slate-800 rounded-xl p-3" aria-label="功能模块列表">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-semibold text-slate-100">功能模块</h3>
              <span className="text-[10px] text-slate-500">{moduleAnalysis.modules.length} 个</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {moduleAnalysis.modules.map((module) => {
                const active = selectedModuleId === module.id;
                return (
                  <button
                    key={module.id}
                    type="button"
                    onClick={() => onSelectModule?.(module.id)}
                    title={module.description}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] transition ${active ? 'text-white ring-2 ring-white/30' : 'text-slate-200 hover:text-white'}`}
                    style={{ backgroundColor: `${module.color}${active ? '66' : '2b'}`, borderColor: `${module.color}99` }}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: module.color }} />
                    <span>{module.name}</span>
                    <span className="font-mono opacity-70">{module.nodeIds.length}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Work Log Panel in Upper Area */}
        {(workLogs.length > 0 || isLoading) && (
          <WorkLogPanel
            logs={workLogs}
            aiRequest={aiRequest}
            aiResponse={aiResponse}
            entryPayloads={entryPayloads}
            subFunctionPayloads={subFunctionPayloads}
            moduleAnalysis={moduleAnalysis}
            codeFiles={codeFiles}
            isAnalyzingAI={isAnalyzingAI}
            isLoadingRepo={isLoading}
            isVerifyingEntry={isVerifyingEntry}
            isAnalyzingSubFunctions={isAnalyzingSubFunctions}
            onSelectFileByPath={onSelectFileByPath}
          />
        )}

        {/* Repo Card if loaded */}
        {repoInfo && (
          <div id="repo-summary-card" className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-3">
            {/* Header */}
            <div className="flex items-start gap-2.5">
              {repoInfo.avatarUrl ? (
                <img
                  src={repoInfo.avatarUrl}
                  alt={repoInfo.owner}
                  className="w-9 h-9 rounded-lg border border-slate-800 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center font-bold text-sm">
                  {repoInfo.owner[0]?.toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <a
                  href={repoInfo.htmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300 transition flex items-center gap-1 truncate"
                >
                  <span className="truncate">{repoInfo.fullName}</span>
                  <ExternalLink className="w-3 h-3 shrink-0 text-slate-500" />
                </a>
                <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                  {repoInfo.description}
                </p>
              </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-slate-900/90 border border-slate-800/80 rounded-lg p-2 flex items-center gap-2">
                <Star className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-500">Stars</div>
                  <div className="font-semibold text-slate-200">{formatNumber(repoInfo.stars)}</div>
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800/80 rounded-lg p-2 flex items-center gap-2">
                <GitFork className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-500">Forks</div>
                  <div className="font-semibold text-slate-200">{formatNumber(repoInfo.forks)}</div>
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800/80 rounded-lg p-2 flex items-center gap-2">
                <HardDrive className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-500">体积</div>
                  <div className="font-semibold text-slate-200">{formatBytes(repoInfo.size * 1024)}</div>
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800/80 rounded-lg p-2 flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-500">协议</div>
                  <div className="font-semibold text-slate-200 truncate">{repoInfo.license || 'None'}</div>
                </div>
              </div>
            </div>

            {/* Language & Updated */}
            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/60">
              {repoInfo.language && (
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span>{repoInfo.language}</span>
                </div>
              )}
              <div className="flex items-center gap-1 text-slate-500 ml-auto">
                <Clock className="w-3 h-3" />
                <span>{new Date(repoInfo.updatedAt).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
        )}

        {/* Reserved Area: File Types Breakdown (未来预留空间之一) */}
        {fileStats.total > 0 && (
          <div id="panel-reserved-distribution" className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <FileCode2 className="w-3.5 h-3.5 text-sky-400" />
                <span>文件类型分布</span>
              </span>
              <span className="text-[10px] text-slate-500 font-mono">共 {fileStats.total} 文件</span>
            </div>

            {/* Distribution Bar */}
            <div className="space-y-1.5">
              {fileStats.topExts.map((item) => (
                <div key={item.ext} className="text-xs space-y-0.5">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span className="font-mono uppercase">.{item.ext}</span>
                    <span>
                      {item.count} <span className="text-slate-500 font-sans">({item.percent}%)</span>
                    </span>
                  </div>
                  <div className="w-full bg-slate-800/80 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-sky-500 h-full rounded-full transition-all duration-300"
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI Analysis Panel (AI 智能代码与架构分析) */}
        {repoInfo && (
          <AIAnalysisCard
            analysis={aiAnalysis}
            isLoading={isAnalyzingAI}
            error={aiError}
            onRefresh={onRunAIAnalysis}
            onSelectEntryFile={onSelectEntryFile}
            codeFilesCount={codeFilesCount}
            verifiedEntry={verifiedEntry}
            isVerifyingEntry={isVerifyingEntry}
            verifyingFilePath={verifyingFilePath}
            evaluatedEntries={evaluatedEntries}
          />
        )}

        {/* Recent Repositories */}
        {recentRepos.length > 0 && (
          <div id="panel-recent-history" className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
              <History className="w-3.5 h-3.5 text-slate-500" />
              <span>最近分析历史</span>
            </div>
            <div className="space-y-1">
              {recentRepos.map((repo) => (
                <button
                  key={repo}
                  type="button"
                  onClick={() => onSelectRecent(repo)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-950/60 hover:bg-slate-800 text-slate-300 hover:text-sky-300 border border-slate-800/60 transition text-xs font-mono truncate block"
                >
                  {repo}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
