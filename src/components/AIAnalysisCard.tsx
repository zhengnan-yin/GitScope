import React, { useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  Code2,
  Layers,
  ArrowRight,
  CheckCircle2,
  FileCode,
  Info,
  AlertTriangle,
  Cpu,
  Target,
} from 'lucide-react';
import { ProjectAIAnalysis, VerifiedEntryResult } from '../types';

interface AIAnalysisCardProps {
  analysis: ProjectAIAnalysis | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSelectEntryFile?: (path: string) => void;
  codeFilesCount?: number;
  verifiedEntry?: VerifiedEntryResult | null;
  isVerifyingEntry?: boolean;
  verifyingFilePath?: string | null;
  evaluatedEntries?: Record<string, VerifiedEntryResult>;
}

export const AIAnalysisCard: React.FC<AIAnalysisCardProps> = ({
  analysis,
  isLoading,
  error,
  onRefresh,
  onSelectEntryFile,
  codeFilesCount,
  verifiedEntry,
  isVerifyingEntry,
  verifyingFilePath,
  evaluatedEntries = {},
}) => {
  const [showAllTech, setShowAllTech] = useState(false);

  // Confidence color mapper
  const getConfidenceBadge = (confidence: string) => {
    switch (confidence.toLowerCase()) {
      case 'high':
        return (
          <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            高置信度
          </span>
        );
      case 'medium':
        return (
          <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
            中置信度
          </span>
        );
      default:
        return (
          <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-800 text-slate-400 border border-slate-700">
            待推测
          </span>
        );
    }
  };

  // Category badge colors
  const getCategoryClass = (category: string) => {
    if (category.includes('前端') || category.includes('UI') || category.includes('样式')) {
      return 'bg-sky-500/10 text-sky-300 border-sky-500/20';
    }
    if (category.includes('后端') || category.includes('服务') || category.includes('接口')) {
      return 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20';
    }
    if (category.includes('构建') || category.includes('打包') || category.includes('工具')) {
      return 'bg-amber-500/10 text-amber-300 border-amber-500/20';
    }
    if (category.includes('语言') || category.includes('运行')) {
      return 'bg-violet-500/10 text-violet-300 border-violet-500/20';
    }
    return 'bg-slate-800 text-slate-300 border-slate-700';
  };

  return (
    <div
      id="ai-analysis-panel"
      className="bg-slate-950/80 border border-sky-900/40 rounded-xl p-3.5 space-y-3 relative overflow-hidden shadow-lg shadow-black/20"
    >
      {/* Decorative ambient background accent */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-sky-500/5 rounded-full blur-2xl pointer-events-none" />

      {/* Header bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <div className="w-5 h-5 rounded-md bg-gradient-to-tr from-sky-500/20 to-indigo-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400">
            <Sparkles className="w-3 h-3 animate-pulse" />
          </div>
          <span className="text-xs font-semibold text-slate-100 flex items-center gap-1">
            <span>AI 架构分析</span>
            <span className="px-1.5 py-0.2 text-[9px] font-mono rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">
              Gemini
            </span>
          </span>
        </div>

        <button
          id="btn-refresh-ai-analysis"
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className={`text-[11px] px-2 py-0.5 rounded border flex items-center gap-1 transition ${
            isLoading
              ? 'bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed'
              : 'text-slate-400 hover:text-sky-300 border-slate-800 hover:border-slate-700 bg-slate-900/60'
          }`}
          title="重新请求 AI 进行项目代码架构深度分析"
        >
          <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin text-sky-400' : ''}`} />
          <span>{isLoading ? '分析中' : '重新分析'}</span>
        </button>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="py-4 px-3 rounded-lg bg-slate-900/70 border border-slate-800/80 space-y-3">
          <div className="flex items-center gap-2 text-xs text-sky-400 font-medium">
            <div className="w-3.5 h-3.5 border-2 border-sky-400/20 border-t-sky-400 rounded-full animate-spin" />
            <span>AI 正在深度解析代码结构...</span>
          </div>
          <div className="space-y-1.5">
            <div className="h-2 bg-slate-800 rounded animate-pulse w-3/4" />
            <div className="h-2 bg-slate-800 rounded animate-pulse w-5/6" />
            <div className="h-2 bg-slate-800 rounded animate-pulse w-1/2" />
          </div>
          {codeFilesCount !== undefined && (
            <p className="text-[10px] text-slate-500 font-mono">
              已过滤非代码资源，正在对 {codeFilesCount} 个代码与配置文件进行多维扫描
            </p>
          )}
        </div>
      )}

      {/* Error state */}
      {!isLoading && error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs space-y-2">
          <div className="flex items-start gap-1.5 text-rose-400 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>AI 分析失败</span>
          </div>
          <p className="text-[11px] text-rose-300/80 leading-relaxed font-mono break-all">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="w-full py-1 text-center bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 rounded text-xs transition font-medium"
          >
            点击重新分析
          </button>
        </div>
      )}

      {/* Empty / Unanalyzed prompt */}
      {!isLoading && !error && !analysis && (
        <div className="py-4 px-3 rounded-lg bg-slate-900/40 border border-dashed border-slate-800 text-center space-y-2">
          <Cpu className="w-6 h-6 mx-auto text-slate-600" />
          <p className="text-xs text-slate-400">已就绪，点击开始提取代码主语言、技术栈与主入口文件</p>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded text-xs font-medium transition shadow-sm"
          >
            开始 AI 分析
          </button>
        </div>
      )}

      {/* Analysis Result Output in Chinese */}
      {!isLoading && !error && analysis && (
        <div className="space-y-3.5 text-xs">
          {/* 1. 主要编程语言 & 项目类型 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1 font-medium">
                <Code2 className="w-3.5 h-3.5 text-sky-400" />
                <span>主要编程语言</span>
              </span>
              {analysis.projectType && (
                <span className="text-[10px] text-slate-400 font-medium px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700/60 truncate max-w-[150px]">
                  {analysis.projectType}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-1 text-xs font-bold rounded-md bg-sky-500/20 text-sky-200 border border-sky-500/30 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
                {analysis.primaryLanguage}
              </span>

              {analysis.secondaryLanguages &&
                analysis.secondaryLanguages.map((lang) => (
                  <span
                    key={lang}
                    className="px-2 py-0.5 text-[11px] rounded bg-slate-900 text-slate-400 border border-slate-800"
                  >
                    {lang}
                  </span>
                ))}
            </div>
          </div>

          {/* 2. 技术栈标签列表 */}
          <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1 font-medium">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                <span>技术栈标签列表</span>
              </span>
              <span className="text-[10px] text-slate-500 font-mono">
                {analysis.techStack?.length || 0} 个生态标签
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(showAllTech ? analysis.techStack : analysis.techStack?.slice(0, 8))?.map((tech) => (
                <div
                  key={tech.name}
                  className={`px-2 py-0.5 rounded text-[11px] border flex items-center gap-1 transition ${getCategoryClass(
                    tech.category
                  )}`}
                  title={tech.description ? `【${tech.category}】${tech.description}` : tech.category}
                >
                  <span className="font-semibold">{tech.name}</span>
                  <span className="text-[9px] opacity-75 font-sans">({tech.category})</span>
                </div>
              ))}
            </div>

            {analysis.techStack && analysis.techStack.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllTech(!showAllTech)}
                className="text-[10px] text-sky-400 hover:text-sky-300 hover:underline pt-0.5 block"
              >
                {showAllTech ? '收起部分标签' : `查看全部 ${analysis.techStack.length} 个技术栈标签...`}
              </button>
            )}
          </div>

          {/* 3. 主入口文件研判与候选列表 */}
          <div className="space-y-2 pt-2 border-t border-slate-800/80">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1 font-medium">
                <Target className="w-3.5 h-3.5 text-amber-400" />
                <span>项目主入口研判</span>
              </span>
              <span className="text-[10px] text-slate-500">点击可在右侧预览源码</span>
            </div>

            {/* Confirmed Real Entry Banner */}
            {verifiedEntry && (
              <div
                onClick={() => onSelectEntryFile && onSelectEntryFile(verifiedEntry.filePath)}
                className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/50 hover:border-emerald-400 text-xs space-y-1.5 shadow-sm cursor-pointer transition group"
                title={`点击直接在代码面板查看真实入口：${verifiedEntry.filePath}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-300 text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>AI 研判确认真实主入口</span>
                  </span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-medium">
                    {verifiedEntry.entryType}
                  </span>
                </div>
                <div className="font-mono text-[11px] font-bold text-emerald-200 group-hover:text-emerald-100 flex items-center justify-between gap-1 pt-0.5">
                  <span className="flex items-center gap-1.5 truncate">
                    <FileCode className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">{verifiedEntry.filePath}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-emerald-400 group-hover:translate-x-0.5 transition shrink-0" />
                </div>
                <p className="text-[11px] text-emerald-200/90 leading-relaxed font-sans">
                  {verifiedEntry.reason}
                </p>
                {verifiedEntry.keySymbols && verifiedEntry.keySymbols.length > 0 && (
                  <div className="flex items-center gap-1 flex-wrap pt-0.5">
                    <span className="text-[10px] text-emerald-400/80">核心特征标识:</span>
                    {verifiedEntry.keySymbols.map((sym) => (
                      <span key={sym} className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-900/60 text-emerald-300 font-mono border border-emerald-700/50">
                        {sym}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Candidate List */}
            <div className="space-y-1.5">
              {analysis.entryFiles && analysis.entryFiles.length > 0 ? (
                analysis.entryFiles.map((entry) => {
                  const isConfirmed = verifiedEntry?.filePath === entry.path;
                  const evalResult = evaluatedEntries[entry.path];
                  const isCurrentVerifying = isVerifyingEntry && verifyingFilePath === entry.path;

                  return (
                    <div
                      key={entry.path}
                      onClick={() => onSelectEntryFile && onSelectEntryFile(entry.path)}
                      className={`p-2 rounded-lg border transition cursor-pointer group ${
                        isConfirmed
                          ? 'bg-emerald-950/40 border-emerald-500/60 shadow-xs'
                          : evalResult && !evalResult.isEntry
                          ? 'bg-slate-900/40 border-slate-800/60 opacity-80'
                          : 'bg-slate-900/90 hover:bg-slate-850 border-slate-800/90 hover:border-sky-500/40'
                      }`}
                      title={`点击在代码面板中查看：${entry.path}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <FileCode className={`w-3 h-3 shrink-0 ${isConfirmed ? 'text-emerald-400' : 'text-sky-400 group-hover:text-sky-300'}`} />
                          <span className={`font-mono text-[11px] font-semibold truncate ${isConfirmed ? 'text-emerald-300' : 'text-slate-200 group-hover:text-sky-300'}`}>
                            {entry.path}
                          </span>
                        </div>
                        <div className="shrink-0 flex items-center gap-1">
                          {isCurrentVerifying ? (
                            <span className="px-1.5 py-0.5 text-[9px] font-medium rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full border border-sky-400 border-t-transparent animate-spin" />
                              <span>研判中</span>
                            </span>
                          ) : isConfirmed ? (
                            <span className="px-1.5 py-0.5 text-[9px] font-medium rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              ✅ 确认真实入口
                            </span>
                          ) : evalResult && !evalResult.isEntry ? (
                            <span className="px-1.5 py-0.5 text-[9px] font-medium rounded bg-slate-800 text-slate-400 border border-slate-700" title={evalResult.reason}>
                              ❌ 排除 (非主入口)
                            </span>
                          ) : (
                            getConfidenceBadge(entry.confidence)
                          )}
                          <ArrowRight className="w-3 h-3 text-slate-600 group-hover:text-sky-400 transition transform group-hover:translate-x-0.5" />
                        </div>
                      </div>
                      {entry.reason && (
                        <p className="text-[10px] text-slate-400 mt-1 leading-normal line-clamp-2 font-sans">
                          {evalResult ? evalResult.reason : entry.reason}
                        </p>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="text-[11px] text-slate-500 italic">未检测到显著的单入口文件（可能为通用库或多模块项目）</p>
              )}
            </div>
          </div>

          {/* 4. 架构特点分析简述 */}
          {analysis.architectureSummary && (
            <div className="pt-2 border-t border-slate-800/80 space-y-1">
              <div className="flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                <Info className="w-3.5 h-3.5 text-slate-500" />
                <span>架构解析与组织特点</span>
              </div>
              <p className="text-[11px] text-slate-300/90 bg-slate-900/60 border border-slate-800/80 rounded-lg p-2.5 leading-relaxed">
                {analysis.architectureSummary}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
