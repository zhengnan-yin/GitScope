import React, { useState } from 'react';
import {
  Code2,
  Search,
  ArrowRight,
  GitBranch,
  FolderTree,
  FileCode2,
  CheckCircle2,
  AlertCircle,
  History,
  Sparkles,
} from 'lucide-react';
import { parseGitHubUrl } from '../utils/github';
import { AnalysisSnapshot } from '../types';

interface HomePageProps {
  onStartAnalysis: (url: string) => void;
  isLoading: boolean;
  recentRepos: string[];
  analysisHistory: AnalysisSnapshot[];
  onLoadHistory: (snapshot: AnalysisSnapshot) => void;
}

const FEATURED_REPOS = [
  { name: 'facebook/react', desc: 'React 核心库', stars: '230k+' },
  { name: 'vuejs/core', desc: 'Vue.js 3 核心', stars: '48k+' },
  { name: 'expressjs/express', desc: 'Node.js Web 框架', stars: '65k+' },
  { name: 'antfu/unocss', desc: '即时原子化 CSS 引擎', stars: '17k+' },
  { name: 'sindresorhus/ky', desc: '微型 HTTP 客户端', stars: '14k+' },
];

export const HomePage: React.FC<HomePageProps> = ({
  onStartAnalysis,
  isLoading,
  recentRepos,
  analysisHistory,
  onLoadHistory,
}) => {
  const [inputUrl, setInputUrl] = useState('');
  const [isTouched, setIsTouched] = useState(false);

  // Validate address
  const validation = parseGitHubUrl(inputUrl);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsTouched(true);
    if (validation.valid && !isLoading) {
      onStartAnalysis(inputUrl);
    }
  };

  const handleQuickSelect = (repo: string) => {
    setInputUrl(repo);
    setIsTouched(true);
    onStartAnalysis(repo);
  };

  return (
    <div className="flex-1 flex flex-col justify-center items-center px-4 py-12 sm:py-16 max-w-4xl mx-auto w-full">
      {/* Brand & Logo Section */}
      <div className="text-center space-y-4 mb-8">
        {/* Logo */}
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-b from-sky-500/20 to-sky-600/10 border border-sky-500/30 text-sky-400 shadow-lg shadow-sky-500/10 mb-2">
          <Code2 className="w-8 h-8 text-sky-400" />
        </div>

        {/* Product Title */}
        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-100">
          GitHub 项目代码分析可视化工具
        </h1>

        {/* Subtitle */}
        <p className="text-sm sm:text-base text-slate-400 max-w-xl mx-auto leading-relaxed">
          输入 GitHub 项目链接，实时校验并解析项目文件层级，以交互式树形图完整呈现代码架构，支持第三方语法高亮即时预览。
        </p>
      </div>

      {/* Main Input Form */}
      <div className="w-full max-w-2xl bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xl backdrop-blur space-y-3">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
              <Search className="w-5 h-5 text-slate-500" />
            </div>

            <input
              id="home-repo-input"
              type="text"
              value={inputUrl}
              onChange={(e) => {
                setInputUrl(e.target.value);
                if (!isTouched) setIsTouched(true);
              }}
              placeholder="请输入 GitHub 项目地址，例如：https://github.com/facebook/react 或 facebook/react"
              className={`w-full bg-slate-950 border rounded-xl pl-11 pr-12 py-3.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none transition ${
                isTouched && inputUrl.trim()
                  ? validation.valid
                    ? 'border-emerald-500/60 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                    : 'border-rose-500/60 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                  : 'border-slate-700/80 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20'
              }`}
            />

            {/* Validation Indicator Icon inside input */}
            {isTouched && inputUrl.trim() && (
              <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                {validation.valid ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-400" />
                )}
              </div>
            )}
          </div>

          {/* Validation Feedback Message */}
          {isTouched && inputUrl.trim() && (
            <div className="text-xs transition-all">
              {validation.valid ? (
                <p className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    地址合法：准备分析仓库 <strong className="font-mono">{validation.owner}/{validation.repo}</strong>
                  </span>
                </p>
              ) : (
                <p className="text-rose-400 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{validation.error}</span>
                </p>
              )}
            </div>
          )}

          {/* Action Analyze Button */}
          <button
            id="home-analyze-button"
            type="submit"
            disabled={isLoading || (isTouched && !validation.valid)}
            className={`w-full py-3.5 px-6 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition duration-150 shadow-lg ${
              isLoading || (isTouched && !validation.valid)
                ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                : 'bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold shadow-sky-500/20 active:scale-[0.99]'
            }`}
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                <span>正在解析仓库文件树...</span>
              </>
            ) : (
              <>
                <span>开始深度分析</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Quick Test Recommendations */}
        <div className="pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>快速体验精选项目：</span>
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {FEATURED_REPOS.map((repo) => (
              <button
                key={repo.name}
                type="button"
                onClick={() => handleQuickSelect(repo.name)}
                className="px-2.5 py-1 text-xs rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80 transition flex items-center gap-1.5 font-mono"
              >
                <span>{repo.name}</span>
                <span className="text-[10px] text-slate-500 font-sans">({repo.stars})</span>
              </button>
            ))}
          </div>
        </div>

        {/* Recent History if available */}
        {analysisHistory.length > 0 && (
          <div className="pt-3 border-t border-slate-800/60">
            <div className="flex items-center justify-between mb-2"><div className="flex items-center gap-1.5 text-xs text-slate-300 font-medium"><History className="w-3.5 h-3.5 text-sky-400" /><span>历史分析记录</span></div><span className="text-[10px] text-slate-500">点击卡片恢复完整结果</span></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {analysisHistory.slice(0, 6).map((item) => (
                <button key={item.id} type="button" onClick={() => onLoadHistory(item)} className="text-left rounded-lg border border-slate-800 bg-slate-950/70 hover:bg-slate-800/80 hover:border-sky-500/50 px-3 py-2.5 transition group">
                  <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs text-sky-300 truncate">{item.repoInfo.fullName}</span><span className="text-[10px] text-slate-500 shrink-0">{new Date(item.savedAt).toLocaleDateString()}</span></div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400 truncate"><span>{item.aiAnalysis?.primaryLanguage || item.repoInfo.language || '未知语言'}</span><span className="text-slate-700">•</span><span>{item.codeFiles.length} 个代码文件</span></div>
                  <div className="mt-1 text-[10px] text-slate-500 truncate">{item.repoInfo.htmlUrl}</div>
                </button>
              ))}
            </div>
          </div>
        )}
        {recentRepos.length > 0 && (
          <div className="pt-2 border-t border-slate-800/60">
            <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1.5">
              <History className="w-3 h-3 text-slate-500" />
              <span>最近分析：</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {recentRepos.slice(0, 4).map((repo) => (
                <button
                  key={repo}
                  type="button"
                  onClick={() => handleQuickSelect(repo)}
                  className="px-2 py-0.5 text-xs rounded bg-slate-950 hover:bg-slate-800 text-sky-400 hover:text-sky-300 border border-slate-800 transition font-mono truncate max-w-[200px]"
                >
                  {repo}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Feature Highlights Section */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-2xl mt-8">
        <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-4 text-left space-y-1.5">
          <div className="w-8 h-8 rounded-lg bg-sky-500/10 text-sky-400 flex items-center justify-center mb-2">
            <GitBranch className="w-4 h-4" />
          </div>
          <h4 className="text-xs font-semibold text-slate-200">地址智能校验</h4>
          <p className="text-xs text-slate-400 leading-relaxed">
            支持标准 URL 与 owner/repo 简写语法，实时正则检测与格式容错。
          </p>
        </div>

        <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-4 text-left space-y-1.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center mb-2">
            <FolderTree className="w-4 h-4" />
          </div>
          <h4 className="text-xs font-semibold text-slate-200">交互式文件树</h4>
          <p className="text-xs text-slate-400 leading-relaxed">
            递归解析 Git Trees 完整层级，支持一键展开/折叠与文件名快速搜索。
          </p>
        </div>

        <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-4 text-left space-y-1.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-2">
            <FileCode2 className="w-4 h-4" />
          </div>
          <h4 className="text-xs font-semibold text-slate-200">专业语法高亮</h4>
          <p className="text-xs text-slate-400 leading-relaxed">
            内置 highlight.js 渲染引擎，覆盖数十种编程语言，配有精准行号与代码复制。
          </p>
        </div>
      </div>
    </div>
  );
};
