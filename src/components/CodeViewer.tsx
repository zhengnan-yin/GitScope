import React, { useState, useMemo } from 'react';
import hljs from 'highlight.js';
import 'highlight.js/styles/atom-one-dark.css';
import {
  Copy,
  Check,
  ExternalLink,
  Download,
  WrapText,
  FileCode,
  Search,
  Maximize2,
  Minimize2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { FileContentState, RepoInfo } from '../types';
import { getLanguageInfo, formatBytes } from '../utils/github';

interface CodeViewerProps {
  fileState: FileContentState | null;
  repoInfo: RepoInfo | null;
  currentBranch: string;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({ fileState, repoInfo, currentBranch }) => {
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  // Copy code handler
  const handleCopy = async () => {
    if (!fileState?.content) return;
    try {
      await navigator.clipboard.writeText(fileState.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const textarea = document.createElement('textarea');
      textarea.value = fileState.content;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Download handler
  const handleDownload = () => {
    if (!fileState) return;
    const fileName = fileState.path.split('/').pop() || 'file';
    const blob = new Blob([fileState.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Language info
  const langInfo = useMemo(() => {
    if (!fileState?.path) return { lang: 'plaintext', label: 'Text' };
    return getLanguageInfo(fileState.path);
  }, [fileState?.path]);

  // Syntax highlighted HTML with lines
  const { highlightedHtml, lineCount } = useMemo(() => {
    if (!fileState?.content || fileState.isBinary || fileState.isImage) {
      return { highlightedHtml: '', lineCount: 0 };
    }

    const code = fileState.content;
    const lines = code.split('\n');

    let highlighted = '';
    try {
      if (hljs.getLanguage(langInfo.lang)) {
        highlighted = hljs.highlight(code, { language: langInfo.lang, ignoreIllegals: true }).value;
      } else {
        highlighted = hljs.highlightAuto(code).value;
      }
    } catch {
      highlighted = code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    return { highlightedHtml: highlighted, lineCount: lines.length };
  }, [fileState?.content, fileState?.isBinary, fileState?.isImage, langInfo.lang]);

  // Breadcrumbs
  const breadcrumbParts = useMemo(() => {
    if (!fileState?.path) return [];
    return fileState.path.split('/');
  }, [fileState?.path]);

  // GitHub file link
  const githubFileUrl = useMemo(() => {
    if (!repoInfo || !fileState?.path) return '';
    return `https://github.com/${repoInfo.owner}/${repoInfo.name}/blob/${currentBranch}/${fileState.path}`;
  }, [repoInfo, fileState?.path, currentBranch]);

  // Render empty state if no file selected
  if (!fileState) {
    return (
      <div id="code-panel-empty" className="h-full flex flex-col items-center justify-center bg-slate-900/60 p-8 text-center text-slate-400 border border-slate-800 rounded-xl">
        <div className="w-16 h-16 rounded-2xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center mb-4 text-slate-500 shadow-inner">
          <FileCode className="w-8 h-8 text-sky-400/70" />
        </div>
        <h3 className="text-base font-semibold text-slate-200 mb-1">未选中文件</h3>
        <p className="text-xs text-slate-400 max-w-sm leading-relaxed mb-4">
          请从中间的文件目录树中点击任意文件，即可在此处查看代码内容并享受语法高亮高精度解析。
        </p>
        <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-800/40 px-3 py-1.5 rounded-lg border border-slate-700/40">
          <span>💡 提示：支持快捷复制、自动折行与在 GitHub 实时查看</span>
        </div>
      </div>
    );
  }

  // Loading state
  if (fileState.loading) {
    return (
      <div id="code-panel-loading" className="h-full flex flex-col items-center justify-center bg-slate-900 border border-slate-800 rounded-xl text-slate-400 p-8">
        <Loader2 className="w-8 h-8 animate-spin text-sky-400 mb-3" />
        <p className="text-sm font-medium text-slate-200">正在加载文件内容...</p>
        <p className="text-xs text-slate-500 mt-1 font-mono">{fileState.path}</p>
      </div>
    );
  }

  // Error state
  if (fileState.error) {
    return (
      <div id="code-panel-error" className="h-full flex flex-col items-center justify-center bg-slate-900 border border-slate-800 rounded-xl text-slate-400 p-8">
        <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mb-3 text-rose-400">
          <AlertCircle className="w-6 h-6" />
        </div>
        <p className="text-sm font-medium text-rose-300">加载文件失败</p>
        <p className="text-xs text-slate-400 mt-1 max-w-md text-center">{fileState.error}</p>
        {githubFileUrl && (
          <a
            href={githubFileUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 transition"
          >
            在 GitHub 网页查看 <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    );
  }

  return (
    <div
      id="code-panel"
      className={`flex flex-col bg-slate-950 border border-slate-800 rounded-xl overflow-hidden transition-all duration-200 ${
        isFullscreen ? 'fixed inset-4 z-50 shadow-2xl ring-1 ring-slate-700' : 'h-full'
      }`}
    >
      {/* Code Header Bar */}
      <div className="shrink-0 bg-slate-900 border-b border-slate-800/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Breadcrumbs & stats */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-slate-400 font-mono truncate">
            <span className="text-slate-500">{repoInfo?.name || 'repo'}</span>
            <span className="text-slate-600">/</span>
            {breadcrumbParts.map((part, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <span className="text-slate-600">/</span>}
                <span
                  className={
                    idx === breadcrumbParts.length - 1
                      ? 'text-sky-300 font-semibold truncate'
                      : 'text-slate-400 truncate hover:text-slate-300'
                  }
                >
                  {part}
                </span>
              </React.Fragment>
            ))}
          </nav>

          {/* Badges */}
          <div className="flex items-center gap-1.5 shrink-0 ml-1">
            <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700 font-medium">
              {langInfo.label}
            </span>
            {lineCount > 0 && (
              <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-slate-800/80 text-slate-400 border border-slate-700/60 font-mono">
                {lineCount} 行
              </span>
            )}
            {fileState.size !== undefined && (
              <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-slate-800/80 text-slate-400 border border-slate-700/60 font-mono">
                {formatBytes(fileState.size)}
              </span>
            )}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Search in file toggle */}
          <button
            id="btn-code-search-toggle"
            type="button"
            onClick={() => setShowSearch(!showSearch)}
            title="在文件中搜索"
            className={`p-1.5 rounded-md text-xs transition flex items-center gap-1 ${
              showSearch ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          {/* Word wrap toggle */}
          <button
            id="btn-code-wrap-toggle"
            type="button"
            onClick={() => setWrapLines(!wrapLines)}
            title={wrapLines ? '关闭自动换行' : '开启自动换行'}
            className={`p-1.5 rounded-md text-xs transition flex items-center gap-1 ${
              wrapLines ? 'bg-slate-800 text-sky-400 border border-slate-700' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
          </button>

          {/* Copy Button */}
          <button
            id="btn-code-copy"
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
            title="复制文件代码"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400 font-medium">已复制</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>复制代码</span>
              </>
            )}
          </button>

          {/* Download Button */}
          <button
            id="btn-code-download"
            type="button"
            onClick={handleDownload}
            title="下载此文件"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          {/* Open on GitHub */}
          {githubFileUrl && (
            <a
              id="btn-code-github"
              href={githubFileUrl}
              target="_blank"
              rel="noreferrer"
              title="在 GitHub 中查看原文件"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          {/* Fullscreen toggle */}
          <button
            id="btn-code-fullscreen"
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            title={isFullscreen ? '退出全屏' : '全屏代码查看'}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Optional Search Bar inside file */}
      {showSearch && (
        <div className="bg-slate-900/90 border-b border-slate-800 px-4 py-2 flex items-center gap-2">
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <input
            id="code-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="在当前代码中查找..."
            className="bg-slate-950 border border-slate-700/80 rounded px-2.5 py-1 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500 flex-1"
          />
          {searchQuery && (
            <span className="text-[11px] text-slate-400">
              匹配: {(fileState.content.match(new RegExp(searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')) || []).length} 处
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setShowSearch(false);
              setSearchQuery('');
            }}
            className="text-xs text-slate-400 hover:text-slate-200 px-2 py-0.5"
          >
            关闭
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto relative bg-[#1e1e24] text-slate-200 font-mono text-xs">
        {fileState.isImage ? (
          /* Image Preview */
          <div className="h-full min-h-[300px] flex flex-col items-center justify-center p-8 bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px]">
            <div className="max-w-full max-h-[500px] overflow-auto p-4 bg-slate-900/80 rounded-xl border border-slate-800 shadow-xl flex items-center justify-center">
              <img
                src={fileState.imageUrl}
                alt={fileState.path}
                className="max-h-[440px] max-w-full object-contain rounded"
                referrerPolicy="no-referrer"
              />
            </div>
            <p className="text-xs text-slate-400 mt-4">图片预览：{fileState.path}</p>
          </div>
        ) : fileState.isBinary ? (
          /* Binary file note */
          <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-400">
            <AlertCircle className="w-8 h-8 text-amber-500 mb-2" />
            <p className="text-sm font-medium text-slate-200 mb-1">二进制格式文件</p>
            <p className="text-xs text-slate-400 mb-4">该文件属于二进制资产，无法直接渲染为文本代码。</p>
            {githubFileUrl && (
              <a
                href={githubFileUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700"
              >
                在 GitHub 下载或查看 <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        ) : (
          /* Code content with line numbers */
          <div className="flex min-w-full">
            {/* Line numbers gutter */}
            <div
              className="select-none py-4 px-3 text-right text-slate-600 bg-[#191920] border-r border-slate-800/80 font-mono text-[12px] leading-6 shrink-0"
              style={{ minWidth: `${Math.max(3, String(lineCount).length) * 0.75 + 1.5}rem` }}
            >
              {Array.from({ length: lineCount }).map((_, i) => (
                <div key={i + 1} className="hover:text-slate-400">
                  {i + 1}
                </div>
              ))}
            </div>

            {/* Code Body */}
            <div className={`flex-1 py-4 px-4 overflow-x-auto ${wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'}`}>
              <pre className="m-0 p-0 font-mono text-[12px] leading-6 bg-transparent">
                <code
                  className={`hljs language-${langInfo.lang} bg-transparent p-0 block`}
                  dangerouslySetInnerHTML={{ __html: highlightedHtml }}
                />
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
