import React from 'react';
import {
  Code2,
  Home,
  Github,
  Star,
  Key,
  Layers,
} from 'lucide-react';
import { RepoInfo } from '../types';
import { formatNumber } from '../utils/github';

interface NavbarProps {
  currentPage: 'home' | 'analysis';
  onNavigateHome: () => void;
  repoInfo: RepoInfo | null;
  hasToken: boolean;
  onOpenTokenModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  onNavigateHome,
  repoInfo,
  hasToken,
  onOpenTokenModal,
}) => {
  return (
    <header className="shrink-0 bg-slate-900/90 backdrop-blur border-b border-slate-800 px-4 sm:px-6 py-2.5 flex items-center justify-between z-30">
      {/* Brand / Logo */}
      <div className="flex items-center gap-3">
        <button
          id="nav-brand-logo"
          type="button"
          onClick={onNavigateHome}
          className="flex items-center gap-2.5 text-left group"
        >
          <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 group-hover:bg-sky-500/20 group-hover:border-sky-400 transition shadow-sm">
            <Code2 className="w-4 h-4 text-sky-400" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-sm text-slate-100 group-hover:text-white transition">
                GitScope
              </span>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.2 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 font-medium">
                v1.0
              </span>
            </div>
            <p className="text-[10px] text-slate-400 leading-none hidden sm:block">
              GitHub 代码分析与可视化
            </p>
          </div>
        </button>

        {/* If in analysis page and repo loaded, show current repo badge */}
        {currentPage === 'analysis' && repoInfo && (
          <div className="hidden md:flex items-center gap-2 ml-4 pl-4 border-l border-slate-800">
            <span className="text-xs text-slate-400 font-mono flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-slate-200 font-medium">{repoInfo.fullName}</span>
            </span>
            <span className="flex items-center gap-1 text-[11px] text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded border border-amber-400/20">
              <Star className="w-3 h-3 fill-amber-400" />
              <span>{formatNumber(repoInfo.stars)}</span>
            </span>
          </div>
        )}
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2">
        {/* API Token indicator */}
        <button
          id="btn-nav-token"
          type="button"
          onClick={onOpenTokenModal}
          className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg border transition ${
            hasToken
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
              : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 border-slate-700/80 hover:bg-slate-800'
          }`}
          title="设置 GitHub Personal Access Token"
        >
          <Key className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{hasToken ? 'Token 已就绪' : 'GitHub Token'}</span>
        </button>

        {/* Back to Home Button (if on analysis page) */}
        {currentPage === 'analysis' && (
          <button
            id="btn-nav-home"
            type="button"
            onClick={onNavigateHome}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
          >
            <Home className="w-3.5 h-3.5" />
            <span>返回首页</span>
          </button>
        )}

        {/* Official GitHub link */}
        {repoInfo?.htmlUrl ? (
          <a
            id="btn-nav-repo-github"
            href={repoInfo.htmlUrl}
            target="_blank"
            rel="noreferrer"
            className="p-1.5 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition"
            title="在 GitHub 访问该仓库"
          >
            <Github className="w-4 h-4" />
          </a>
        ) : (
          <a
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="p-1.5 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition"
            title="前往 GitHub"
          >
            <Github className="w-4 h-4" />
          </a>
        )}
      </div>
    </header>
  );
};
