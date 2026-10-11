import React, { useState, useCallback, useRef, useEffect } from 'react';
import { LeftPanel } from './LeftPanel';
import { FileTree } from './FileTree';
import { CodeViewer } from './CodeViewer';
import { FunctionGraphPanel } from './FunctionGraphPanel';
import { ResizeHandle } from './ResizeHandle';
import {
  RepoInfo,
  TreeNode,
  FileContentState,
  ProjectAIAnalysis,
  WorkLogItem,
  VerifiedEntryResult,
  EntryVerificationPayload,
  FunctionCallGraph,
  SubFunctionItem,
  SubFunctionAnalysisPayload,
  FunctionModuleAnalysis,
} from '../types';
import {
  AlertTriangle,
  RotateCcw,
  Key,
  FolderTree,
  FileCode,
  SlidersHorizontal,
  Network,
  Columns,
  Maximize2,
} from 'lucide-react';

interface AnalysisPageProps {
  currentUrl: string;
  onUrlChange: (url: string) => void;
  onAnalyze: (targetUrl?: string) => void;
  isLoading: boolean;
  error: string | null;
  repoInfo: RepoInfo | null;
  tree: TreeNode[];
  branches: string[];
  currentBranch: string;
  onBranchChange: (branch: string) => void;
  selectedFile: FileContentState | null;
  onSelectFile: (node: TreeNode) => void;
  onSelectFileByPath: (filePath: string) => void;
  isLoadingFile: boolean;
  token: string;
  onTokenChange: (token: string) => void;
  recentRepos: string[];
  onSelectRecent: (repoUrl: string) => void;
  onOpenTokenModal: () => void;
  aiAnalysis: ProjectAIAnalysis | null;
  isAnalyzingAI: boolean;
  aiError: string | null;
  onRunAIAnalysis: () => void;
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
  verifyingFilePath?: string | null;
  evaluatedEntries?: Record<string, VerifiedEntryResult>;
  functionGraph?: FunctionCallGraph | null;
  isAnalyzingSubFunctions?: boolean;
  onRefreshSubFunctions?: () => void;
  onDrillDownNode?: (node: SubFunctionItem) => void;
}

type MobileTab = 'left' | 'tree' | 'code' | 'panorama';

export const AnalysisPage: React.FC<AnalysisPageProps> = ({
  currentUrl,
  onUrlChange,
  onAnalyze,
  isLoading,
  error,
  repoInfo,
  tree,
  branches,
  currentBranch,
  onBranchChange,
  selectedFile,
  onSelectFile,
  onSelectFileByPath,
  isLoadingFile,
  token,
  onTokenChange,
  recentRepos,
  onSelectRecent,
  onOpenTokenModal,
  aiAnalysis,
  isAnalyzingAI,
  aiError,
  onRunAIAnalysis,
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
  verifyingFilePath = null,
  evaluatedEntries = {},
  functionGraph = null,
  isAnalyzingSubFunctions = false,
  onRefreshSubFunctions,
  onDrillDownNode,
}) => {
  const [mobileTab, setMobileTab] = useState<MobileTab>('tree');
  const [isPanoramaVisible, setIsPanoramaVisible] = useState(true);
  const [isPanoramaMaximized, setIsPanoramaMaximized] = useState(false);

  // Default Widths for 4 Resizable Panels
  const DEFAULT_LEFT_WIDTH = 330;
  const DEFAULT_TREE_WIDTH = 270;
  const DEFAULT_PANORAMA_WIDTH = 460;

  const containerRef = useRef<HTMLDivElement>(null);

  // Responsive desktop detection for inline styles
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 1024 : true);

  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Panel Width States with localStorage persistence
  const [leftWidth, setLeftWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('github_analyzer_left_width');
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= 220 && val <= 600) return val;
      }
    } catch {}
    return DEFAULT_LEFT_WIDTH;
  });

  const [treeWidth, setTreeWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('github_analyzer_tree_width');
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= 160 && val <= 500) return val;
      }
    } catch {}
    return DEFAULT_TREE_WIDTH;
  });

  const [panoramaWidth, setPanoramaWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('github_analyzer_panorama_width');
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= 240 && val <= 850) return val;
      }
    } catch {}
    return DEFAULT_PANORAMA_WIDTH;
  });

  // Save widths to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('github_analyzer_left_width', String(leftWidth));
    } catch {}
  }, [leftWidth]);

  useEffect(() => {
    try {
      localStorage.setItem('github_analyzer_tree_width', String(treeWidth));
    } catch {}
  }, [treeWidth]);

  useEffect(() => {
    try {
      localStorage.setItem('github_analyzer_panorama_width', String(panoramaWidth));
    } catch {}
  }, [panoramaWidth]);

  // Drag handlers with container width boundary checks (ensures code viewer keeps >= 260px)
  const handleDragLeft = useCallback(
    (deltaX: number) => {
      setLeftWidth((prev) => {
        const containerW = containerRef.current?.clientWidth || window.innerWidth;
        const currentTreeW = treeWidth;
        const currentPanoW = isPanoramaVisible && !isPanoramaMaximized ? panoramaWidth : 0;
        const maxLeft = Math.max(220, containerW - currentTreeW - currentPanoW - 280);
        const next = Math.min(Math.max(prev + deltaX, 220), Math.min(maxLeft, 600));
        return Math.round(next);
      });
    },
    [treeWidth, panoramaWidth, isPanoramaVisible, isPanoramaMaximized]
  );

  const handleDragTree = useCallback(
    (deltaX: number) => {
      setTreeWidth((prev) => {
        const containerW = containerRef.current?.clientWidth || window.innerWidth;
        const currentLeftW = leftWidth;
        const currentPanoW = isPanoramaVisible && !isPanoramaMaximized ? panoramaWidth : 0;
        const maxTree = Math.max(160, containerW - currentLeftW - currentPanoW - 280);
        const next = Math.min(Math.max(prev + deltaX, 160), Math.min(maxTree, 500));
        return Math.round(next);
      });
    },
    [leftWidth, panoramaWidth, isPanoramaVisible, isPanoramaMaximized]
  );

  const handleDragPanorama = useCallback(
    (deltaX: number) => {
      setPanoramaWidth((prev) => {
        const containerW = containerRef.current?.clientWidth || window.innerWidth;
        const currentLeftW = leftWidth;
        const currentTreeW = treeWidth;
        const maxPano = Math.max(240, containerW - currentLeftW - currentTreeW - 280);
        // Dragging left (negative deltaX) widens panorama; dragging right narrows panorama
        const next = Math.min(Math.max(prev - deltaX, 240), Math.min(maxPano, 850));
        return Math.round(next);
      });
    },
    [leftWidth, treeWidth]
  );

  // Wrap file selection to switch to code tab on small screens
  const handleSelectFileAndTab = (node: TreeNode) => {
    onSelectFile(node);
    if (node.type === 'blob') {
      setMobileTab('code');
    }
  };

  const handleSelectEntryFileAndTab = (filePath: string) => {
    onSelectFileByPath(filePath);
    setMobileTab('code');
  };

  // If there's an error during repo tree analysis
  if (error && !isLoading && tree.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-xl mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mb-4 text-rose-400">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-bold text-slate-100 mb-2">解析项目失败</h2>
        <p className="text-sm text-slate-400 leading-relaxed mb-6 bg-slate-900 border border-slate-800 rounded-xl p-4 text-left font-mono text-xs">
          {error}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onAnalyze()}
            className="flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium rounded-lg transition shadow-md shadow-sky-600/20"
          >
            <RotateCcw className="w-4 h-4" />
            <span>重新尝试</span>
          </button>
          <button
            type="button"
            onClick={onOpenTokenModal}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700 transition"
          >
            <Key className="w-4 h-4 text-emerald-400" />
            <span>配置 GitHub Token</span>
          </button>
        </div>
      </div>
    );
  }

  const subCount = functionGraph?.subFunctions.length || 0;

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Mobile Tab Switcher Bar (only visible on small screens < 1024px) */}
      <div className="lg:hidden shrink-0 bg-slate-900 border-b border-slate-800 px-3 py-1.5 flex items-center justify-around text-xs">
        <button
          type="button"
          onClick={() => setMobileTab('left')}
          className={`flex items-center gap-1.5 py-1 px-2.5 rounded-lg font-medium transition ${
            mobileTab === 'left'
              ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>控制面板</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('tree')}
          className={`flex items-center gap-1.5 py-1 px-2.5 rounded-lg font-medium transition ${
            mobileTab === 'tree'
              ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <FolderTree className="w-3.5 h-3.5" />
          <span>文件目录</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('code')}
          className={`flex items-center gap-1.5 py-1 px-2.5 rounded-lg font-medium transition ${
            mobileTab === 'code'
              ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <FileCode className="w-3.5 h-3.5" />
          <span>代码预览</span>
          {selectedFile && <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />}
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('panorama')}
          className={`flex items-center gap-1.5 py-1 px-2.5 rounded-lg font-medium transition ${
            mobileTab === 'panorama'
              ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Network className="w-3.5 h-3.5" />
          <span>全景图</span>
          {subCount > 0 && (
            <span className="px-1 py-0.2 rounded text-[10px] bg-sky-500/30 text-sky-300 font-mono">
              {subCount}
            </span>
          )}
        </button>
      </div>

      {/* Main Multi-Column Layout Container */}
      <main className="flex-1 p-3 sm:p-4 overflow-hidden">
        <div
          ref={containerRef}
          className="h-full flex flex-col lg:flex-row gap-3 lg:gap-1 overflow-hidden"
        >
          {/* Column 1: Left Panel (Input + Logs + Analysis) */}
          <section
            aria-label="控制面板"
            style={isDesktop && !isPanoramaMaximized ? { width: `${leftWidth}px` } : undefined}
            className={`shrink-0 h-full overflow-hidden ${
              isPanoramaMaximized ? 'hidden' : mobileTab === 'left' ? 'w-full flex flex-col' : 'hidden lg:flex lg:flex-col'
            }`}
          >
            <LeftPanel
              currentUrl={currentUrl}
              onUrlChange={onUrlChange}
              onAnalyze={onAnalyze}
              isLoading={isLoading}
              repoInfo={repoInfo}
              tree={tree}
              branches={branches}
              currentBranch={currentBranch}
              onBranchChange={onBranchChange}
              token={token}
              onTokenChange={onTokenChange}
              recentRepos={recentRepos}
              onSelectRecent={onSelectRecent}
              aiAnalysis={aiAnalysis}
              isAnalyzingAI={isAnalyzingAI}
              aiError={aiError}
              onRunAIAnalysis={onRunAIAnalysis}
              onSelectEntryFile={handleSelectEntryFileAndTab}
              onSelectFileByPath={onSelectFileByPath}
              codeFiles={codeFiles}
              codeFilesCount={codeFilesCount}
              workLogs={workLogs}
              aiRequest={aiRequest}
              aiResponse={aiResponse}
              entryPayloads={entryPayloads}
              subFunctionPayloads={subFunctionPayloads}
              moduleAnalysis={moduleAnalysis}
              selectedModuleId={selectedModuleId}
              onSelectModule={onSelectModule}
              verifiedEntry={verifiedEntry}
              isVerifyingEntry={isVerifyingEntry}
              isAnalyzingSubFunctions={isAnalyzingSubFunctions}
              verifyingFilePath={verifyingFilePath}
              evaluatedEntries={evaluatedEntries}
            />
          </section>

          {/* Resizer 1: Between Left Panel and File Tree */}
          {!isPanoramaMaximized && (
            <ResizeHandle
              onDrag={handleDragLeft}
              onDoubleClick={() => setLeftWidth(DEFAULT_LEFT_WIDTH)}
              title="按住拖拽调整控制面板宽度（双击恢复默认330px）"
            />
          )}

          {/* Column 2: Middle Panel (Project File Hierarchy Tree) */}
          <section
            aria-label="项目文件树"
            style={isDesktop && !isPanoramaMaximized ? { width: `${treeWidth}px` } : undefined}
            className={`shrink-0 h-full overflow-hidden ${
              isPanoramaMaximized ? 'hidden' : mobileTab === 'tree' ? 'w-full flex flex-col' : 'hidden lg:flex lg:flex-col'
            }`}
          >
            <FileTree
              tree={tree}
              selectedPath={selectedFile?.path || null}
              onSelectFile={handleSelectFileAndTab}
              isLoadingFile={isLoadingFile}
            />
          </section>

          {/* Resizer 2: Between File Tree and Code Panel */}
          {!isPanoramaMaximized && (
            <ResizeHandle
              onDrag={handleDragTree}
              onDoubleClick={() => setTreeWidth(DEFAULT_TREE_WIDTH)}
              title="按住拖拽调整文件目录宽度（双击恢复默认270px）"
            />
          )}

          {/* Column 3: Code Panel (with Syntax Highlighting) */}
          <section
            aria-label="代码详情"
            className={`h-full min-w-0 overflow-hidden ${
              isPanoramaMaximized
                ? 'hidden'
                : 'flex-1 hidden lg:flex lg:flex-col'
            } ${mobileTab === 'code' ? '!w-full !flex !flex-col' : ''}`}
          >
            <div className="flex-1 flex flex-col h-full min-w-0 relative">
              <CodeViewer
                fileState={selectedFile}
                repoInfo={repoInfo}
                currentBranch={currentBranch}
              />

              {/* Floating Panorama Dock Button if panorama panel is collapsed */}
              {!isPanoramaVisible && (
                <button
                  type="button"
                  onClick={() => setIsPanoramaVisible(true)}
                  className="hidden lg:flex absolute top-14 right-3 z-20 items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600/90 hover:bg-sky-500 text-white text-xs font-semibold shadow-lg backdrop-blur-xs transition"
                >
                  <Network className="w-3.5 h-3.5" />
                  <span>打开函数全景图</span>
                  {subCount > 0 && <span className="bg-sky-950/70 px-1.5 py-0.5 rounded text-[10px]">{subCount}</span>}
                </button>
              )}
            </div>
          </section>

          {/* Resizer 3: Between Code Panel and Panorama Call Graph Panel */}
          {isPanoramaVisible && !isPanoramaMaximized && (
            <ResizeHandle
              onDrag={handleDragPanorama}
              onDoubleClick={() => setPanoramaWidth(DEFAULT_PANORAMA_WIDTH)}
              title="按住拖拽调整全景图面板宽度（双击恢复默认460px）"
            />
          )}

          {/* Column 4: Panorama Call Graph Panel (新增全景图面板 - 位于源码面板右侧) */}
          {isPanoramaVisible && (
            <section
              aria-label="函数调用全景图"
              style={isDesktop && !isPanoramaMaximized ? { width: `${panoramaWidth}px` } : undefined}
              className={`h-full overflow-hidden ${
                isPanoramaMaximized
                  ? 'flex-1 flex flex-col'
                  : 'shrink-0 hidden lg:flex lg:flex-col'
              } ${mobileTab === 'panorama' ? '!w-full !flex !flex-col' : ''}`}
            >
              <FunctionGraphPanel
                graph={functionGraph}
                modules={moduleAnalysis?.modules || []}
                selectedModuleId={selectedModuleId}
                isLoading={isAnalyzingSubFunctions}
                onRefresh={onRefreshSubFunctions}
                onSelectFile={handleSelectEntryFileAndTab}
                onDrillDownNode={onDrillDownNode}
                onClosePanel={() => setIsPanoramaVisible(false)}
                isMaximized={isPanoramaMaximized}
                onToggleMaximize={() => setIsPanoramaMaximized(!isPanoramaMaximized)}
              />
            </section>
          )}
        </div>
      </main>
    </div>
  );
};
