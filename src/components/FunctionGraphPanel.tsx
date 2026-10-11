import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  FunctionCallGraph,
  SubFunctionItem,
  FunctionModule,
} from '../types';
import {
  Network,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Minimize2,
  FileCode2,
  Sparkles,
  ArrowDownRight,
  CheckCircle2,
  HelpCircle,
  XCircle,
  RefreshCw,
  CornerDownRight,
  ExternalLink,
  ChevronRight,
  Layers,
} from 'lucide-react';

interface FunctionGraphPanelProps {
  graph: FunctionCallGraph | null;
  isLoading: boolean;
  onRefresh?: () => void;
  onSelectFile?: (filePath: string) => void;
  onDrillDownNode?: (node: SubFunctionItem) => void;
  onClosePanel?: () => void;
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
  modules?: FunctionModule[];
  selectedModuleId?: string | null;
}

function flattenSubFunctions(
  items: SubFunctionItem[],
  depth = 0
): Array<{ item: SubFunctionItem; depth: number }> {
  return items.flatMap((item) => [
    { item, depth },
    ...(item.children ? flattenSubFunctions(item.children, depth + 1) : []),
  ]);
}

export const FunctionGraphPanel: React.FC<FunctionGraphPanelProps> = ({
  graph,
  isLoading,
  onRefresh,
  onSelectFile,
  onDrillDownNode,
  onClosePanel,
  isMaximized = false,
  onToggleMaximize,
  modules = [],
  selectedModuleId = null,
}) => {
  // Pan and Zoom states
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 40, y: 30 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  // Selected node for detailed sidebar inspection or tooltip
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Reset view to origin
  const handleResetView = useCallback(() => {
    setScale(1);
    setPan({ x: 40, y: 30 });
  }, []);

  // Zoom helpers
  const handleZoomIn = () => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))));
  const handleZoomOut = () => setScale((s) => Math.max(0.35, Number((s - 0.15).toFixed(2))));

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomDelta = e.deltaY > 0 ? -0.1 : 0.1;
    setScale((prev) => Math.min(2.5, Math.max(0.35, Number((prev + zoomDelta).toFixed(2)))));
  };

  // Drag to pan
  const handleMouseDown = (e: React.MouseEvent) => {
    // Only drag with left click and not on interactive buttons
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('a')) return;

    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX - pan.x,
      y: e.clientY - pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Touch drag support
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      setIsDragging(true);
      dragStartRef.current = {
        x: touch.clientX - pan.x,
        y: touch.clientY - pan.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || e.touches.length !== 1) return;
    const touch = e.touches[0];
    setPan({
      x: touch.clientX - dragStartRef.current.x,
      y: touch.clientY - dragStartRef.current.y,
    });
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  // Statistics
  const flattenedSubFunctions = graph ? flattenSubFunctions(graph.subFunctions) : [];
  const totalSub = flattenedSubFunctions.length;
  const drillDownCandidates = flattenedSubFunctions.filter(({ item }) => item.drillDownRecommendation === 1).length;
  const neutralCandidates = flattenedSubFunctions.filter(({ item }) => item.drillDownRecommendation === 0).length;
  const moduleById = new Map(modules.map((module) => [module.id, module]));
  const rootModule = moduleById.get(graph?.parentFunction.moduleId || '');

  return (
    <div
      id="function-graph-panel"
      className="flex flex-col h-full bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl select-none"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-950/80 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
            <Network className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs sm:text-sm font-semibold text-slate-100 truncate">函数调用全景图</h3>
              {isLoading && (
                <span className="flex items-center gap-1 text-[10px] text-sky-400 font-medium px-1.5 py-0.5 rounded bg-sky-950/60 border border-sky-800/60 animate-pulse">
                  <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                  分析中
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {graph
                ? `入口 ${graph.parentFunction.name}() · 子函数 ${totalSub} 个（${drillDownCandidates} 个推荐下钻）`
                : '入口函数及其调用拓扑识别'}
            </p>
          </div>
        </div>

        {/* Header Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              title="重新分析函数调用"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/80 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-sky-400' : ''}`} />
            </button>
          )}

          {onToggleMaximize && (
            <button
              type="button"
              onClick={onToggleMaximize}
              title={isMaximized ? '退出最大化' : '全景图最大化'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/80 transition"
            >
              {isMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}

          {onClosePanel && (
            <button
              type="button"
              onClick={onClosePanel}
              title="收起全景图"
              className="px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
            >
              收起
            </button>
          )}
        </div>
      </div>

      {/* Main Interactive Canvas Area */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`relative flex-1 overflow-hidden bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] bg-slate-950/95 ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Loading Overlay */}
        {isLoading && !graph && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/80 backdrop-blur-xs p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center mb-3 text-sky-400">
              <RefreshCw className="w-6 h-6 animate-spin" />
            </div>
            <h4 className="text-sm font-semibold text-slate-200 mb-1">正在识别关键子函数拓扑...</h4>
            <p className="text-xs text-slate-400 max-w-sm">
              Gemini 3 Flash 正在从入口源码中逐行剖析函数调用链条，结合项目目录推导文件归属与下钻价值。
            </p>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !graph && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex items-center justify-center mb-3 text-slate-400">
              <Network className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-medium text-slate-200 mb-1">暂无函数调用全景图</h4>
            <p className="text-xs text-slate-400 max-w-sm mb-4">
              当确定主入口文件后，系统将自动发起关键子函数拓扑分析，并在本画布中绘制树形调用全景。
            </p>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold transition shadow"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>立即启动子函数分析</span>
              </button>
            )}
          </div>
        )}

        {/* Zoom & Canvas Controls (Bottom-Right Floating Toolbar) */}
        <div className="absolute bottom-3 right-3 z-30 flex items-center gap-1 bg-slate-900/90 backdrop-blur-md border border-slate-800/90 rounded-lg p-1 shadow-lg text-slate-300 text-xs">
          <button
            type="button"
            onClick={handleZoomIn}
            title="放大"
            className="p-1.5 rounded hover:bg-slate-800 hover:text-white transition"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            title="缩小"
            className="p-1.5 rounded hover:bg-slate-800 hover:text-white transition"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            title="重置视图"
            className="px-2 py-1 rounded hover:bg-slate-800 hover:text-white transition text-[11px] font-mono"
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            type="button"
            onClick={handleResetView}
            title="复位到原点"
            className="p-1.5 rounded hover:bg-slate-800 hover:text-white transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Drill-down Legend Badge (Top-Left Floating) */}
        {graph && (
          <div className="absolute top-3 left-3 z-30 flex flex-wrap items-center gap-2 bg-slate-900/80 backdrop-blur-md border border-slate-800/80 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-300">
            <span className="text-slate-400 font-medium">下钻研判:</span>
            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              1 建议下钻 ({drillDownCandidates})
            </span>
            <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              0 视需要 ({neutralCandidates})
            </span>
            <span className="inline-flex items-center gap-1 text-slate-400 font-medium">
              <span className="w-2 h-2 rounded-full bg-slate-500" />
              -1 无需下钻
            </span>
          </div>
        )}

        {/* Transformable Canvas Content */}
        {graph && (
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
              transformOrigin: '0 0',
              transition: isDragging ? 'none' : 'transform 0.08s ease-out',
            }}
            className="absolute left-0 top-0 p-6 will-change-transform"
          >
            {/* Tree Diagram Layout according to user sketch image.png */}
            <div className="flex flex-col items-start min-w-[500px]">
              {/* ROOT NODE (Parent Entry Function) */}
              <div className="relative group">
                <div
                  className={`w-[260px] sm:w-[280px] rounded-xl border-2 transition-all shadow-md overflow-hidden bg-slate-900/95 ${selectedModuleId && graph.parentFunction.moduleId !== selectedModuleId ? 'opacity-30 grayscale' : ''} ${
                    selectedNodeId === 'root'
                      ? 'border-sky-400 ring-2 ring-sky-400/30'
                      : 'border-slate-300 dark:border-slate-600 hover:border-sky-400'
                  }`}
                  onClick={() => setSelectedNodeId('root')}
                >
                  {/* Card Header: File Name (as in user sketch) */}
                  <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-700" style={{ backgroundColor: rootModule ? `${rootModule.color}55` : undefined }}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectFile?.(graph.parentFunction.filePath);
                      }}
                      title="在代码面板中查看文件"
                      className="flex items-center gap-1.5 text-xs font-mono font-semibold text-sky-300 hover:text-sky-200 hover:underline truncate"
                    >
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                      <span className="truncate">{graph.parentFunction.filePath}</span>
                    </button>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 shrink-0">
                      主入口
                    </span>
                  </div>

                  {/* Card Body: Function Name & Description (as in user sketch) */}
                  <div className="p-3 space-y-1.5">
                    <div className="font-mono font-bold text-sm sm:text-base text-slate-100 flex items-center gap-1.5">
                      <span>{graph.parentFunction.name}()</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                      {graph.parentFunction.description || '主入口函数'}
                    </p>
                  </div>
                </div>

                {/* Vertical Dashed Line going down from root (as in user sketch) */}
                <div className="absolute left-[70px] top-[100%] w-[2px] h-[36px] border-l-2 border-dashed border-slate-400 dark:border-slate-500" />
              </div>

              {/* Trunk and Children Section */}
              <div className="relative pl-[70px] pt-[36px] flex flex-col">
                {/* Vertical Continuous Trunk Line */}
                <div
                  className="absolute left-[70px] top-0 bottom-[32px] w-[2px] border-l-2 border-dashed border-slate-400 dark:border-slate-500"
                  style={{ display: graph.subFunctions.length > 0 ? 'block' : 'none' }}
                />

                {/* List of Sub-Function Nodes */}
                <div className="flex flex-col space-y-5">
                  {flattenedSubFunctions.map(({ item: subFn, depth }, index) => {
                    const isSelected = selectedNodeId === subFn.id;
                    const isRecommended = subFn.drillDownRecommendation === 1;
                    const isNeutral = subFn.drillDownRecommendation === 0;
                    const isNodeBusy = subFn.status === 'locating' || subFn.status === 'analyzing';
                    const canRetry = subFn.drillDownRecommendation !== -1 && !isNodeBusy;
                    const nodeModule = moduleById.get(subFn.moduleId || '');
                    const isDimmed = Boolean(selectedModuleId && subFn.moduleId !== selectedModuleId);
                    const statusLabel =
                      subFn.status === 'locating'
                        ? '定位中'
                        : subFn.status === 'analyzing'
                        ? '分析中'
                        : subFn.status === 'analyzed'
                        ? '已分析'
                        : subFn.status === 'skipped'
                        ? '已停止'
                        : subFn.status === 'error'
                        ? '失败'
                        : '待分析';

                    return (
                      <div
                        key={subFn.id || index}
                        className="relative flex items-center pl-7 group"
                        style={{ marginLeft: `${depth * 120}px` }}
                      >
                        {/* Horizontal Dashed Branch Connector (as in user sketch) */}
                        <div
                          className="absolute top-1/2 -translate-y-1/2 h-[2px] border-t-2 border-dashed border-slate-400 dark:border-slate-500"
                          style={{ left: `-${depth * 120 + 28}px`, width: `${depth * 120 + 28}px` }}
                        />

                        {/* SUB FUNCTION NODE CARD */}
                        <div
                          className={`w-[260px] sm:w-[290px] rounded-xl border-2 transition-all shadow-md overflow-hidden bg-slate-900/95 ${isDimmed ? 'opacity-25 grayscale' : ''} ${
                            isSelected
                              ? 'border-sky-400 ring-2 ring-sky-400/30'
                              : isRecommended
                              ? 'border-emerald-500/70 hover:border-emerald-400'
                              : isNeutral
                              ? 'border-amber-500/60 hover:border-amber-400'
                              : 'border-slate-700 hover:border-slate-500'
                          }`}
                          onClick={() => setSelectedNodeId(subFn.id)}
                        >
                          {/* Card Header: File Name + Drill-down badge (as in user sketch) */}
                          <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-700/80" style={{ backgroundColor: nodeModule ? `${nodeModule.color}55` : undefined }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectFile?.(subFn.filePath);
                              }}
                              title={`查看定义文件: ${subFn.filePath}`}
                              className="flex items-center gap-1.5 text-xs font-mono font-medium text-slate-200 hover:text-sky-300 hover:underline truncate max-w-[160px]"
                            >
                              <FileCode2 className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{subFn.filePath}</span>
                            </button>

                            {/* Drill-down recommendation badge */}
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 flex items-center gap-1 ${
                                isRecommended
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : isNeutral
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-slate-800 text-slate-400 border border-slate-700'
                              }`}
                              title={subFn.drillDownReason}
                            >
                              {isRecommended && <CheckCircle2 className="w-2.5 h-2.5" />}
                              {isNeutral && <HelpCircle className="w-2.5 h-2.5" />}
                              {!isRecommended && !isNeutral && <XCircle className="w-2.5 h-2.5" />}
                              <span>
                                {isRecommended
                                  ? '需下钻 (1)'
                                  : isNeutral
                                  ? '视需要 (0)'
                                  : '无需下钻 (-1)'}
                              </span>
                            </span>
                          </div>

                          {/* Card Body: Function Name & Description (as in user sketch) */}
                          <div className="p-3 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-sm text-slate-100 truncate">
                                {subFn.name}()
                              </span>
                              <span
                                className={`text-[10px] font-medium shrink-0 ${
                                  subFn.status === 'error'
                                    ? 'text-rose-400'
                                    : subFn.status === 'skipped'
                                    ? 'text-slate-400'
                                    : isNodeBusy
                                    ? 'text-sky-400'
                                    : subFn.status === 'analyzed'
                                    ? 'text-emerald-400'
                                    : 'text-slate-400'
                                }`}
                              >
                                {statusLabel}
                              </span>
                            </div>

                            {subFn.invocationLocation && (
                              <p className="text-[10px] text-slate-400 font-mono truncate">
                                调用位置: {subFn.invocationLocation}
                              </p>
                            )}

                            {subFn.definitionLocation && (
                              <p className="text-[10px] text-sky-300 font-mono truncate">
                                定义: {subFn.definitionLocation.filePath}:{subFn.definitionLocation.startLine}-
                                {subFn.definitionLocation.endLine} · {subFn.definitionLocation.stage}
                              </p>
                            )}

                            <p className="text-xs text-slate-300 leading-snug line-clamp-2">
                              {subFn.description || '子函数逻辑'}
                            </p>

                            {/* Drill-down reason note on hover/selection */}
                            {subFn.drillDownReason && (
                              <p className="text-[11px] text-slate-400 italic bg-slate-950/50 rounded px-2 py-1 border border-slate-800/80">
                                💡 {subFn.drillDownReason}
                              </p>
                            )}

                            {subFn.stopReason && (
                              <p
                                className={`text-[11px] rounded px-2 py-1 border ${
                                  subFn.status === 'error'
                                    ? 'text-rose-300 bg-rose-950/30 border-rose-900/60'
                                    : 'text-slate-300 bg-slate-950/50 border-slate-800/80'
                                }`}
                              >
                                {subFn.stopReason}
                              </p>
                            )}

                            {/* Footer Actions (Drill-down action reserved for recursive analysis) */}
                            <div className="pt-1 flex items-center justify-between border-t border-slate-800/60">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectFile?.(subFn.filePath);
                                }}
                                className="text-[11px] text-sky-400 hover:text-sky-300 font-medium inline-flex items-center gap-1 hover:underline"
                              >
                                <span>定位源码</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </button>

                              {/* Interactive drill-down button - requirement 5: reserved for recursive analysis */}
                              <button
                                type="button"
                                disabled={!canRetry}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDrillDownNode?.(subFn);
                                }}
                                className={`text-[11px] font-medium px-2 py-0.5 rounded transition inline-flex items-center gap-1 disabled:cursor-not-allowed disabled:opacity-50 ${
                                  isRecommended
                                    ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                                }`}
                                title={canRetry ? '重新执行受深度限制的递归分析' : subFn.stopReason || '当前节点不可下钻'}
                              >
                                {isNodeBusy ? (
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                ) : (
                                  <CornerDownRight className="w-3 h-3" />
                                )}
                                <span>{subFn.status === 'error' || subFn.status === 'skipped' ? '重试' : '下钻分析'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Summary Bar */}
      {graph?.summary && (
        <div className="px-3.5 py-2 bg-slate-950/90 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 truncate pr-2">
            <span className="font-semibold text-slate-300 shrink-0">架构评注:</span>
            <span className="truncate text-slate-400">{graph.summary}</span>
          </div>
          <div className="text-[10px] text-slate-400 shrink-0 font-mono hidden sm:inline">
            滚轮缩放 · 拖拽平移 · 支持点击下钻
          </div>
        </div>
      )}
    </div>
  );
};
