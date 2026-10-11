import React, { useState, useMemo } from 'react';
import {
  Activity,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  ChevronDown,
  ChevronUp,
  Maximize2,
  X,
  Copy,
  Check,
  FileCode,
  Filter,
  Github,
  Sparkles,
  Send,
  Search,
  Code2,
  Target,
  Network,
  ListFilter,
  ChevronRight,
  ArrowRight,
  Layers,
  Info,
} from 'lucide-react';
import { WorkLogItem, EntryVerificationPayload, SubFunctionAnalysisPayload, FunctionModuleAnalysis } from '../types';
import { truncateJsonFields } from '../utils/ai';
import { findSubFunctionPayloadForLog } from '../utils/workLogPayload';

interface WorkLogPanelProps {
  logs: WorkLogItem[];
  aiRequest: any;
  aiResponse: any;
  entryPayloads?: EntryVerificationPayload[];
  subFunctionPayloads?: SubFunctionAnalysisPayload[];
  moduleAnalysis?: FunctionModuleAnalysis | null;
  codeFiles?: string[];
  isAnalyzingAI: boolean;
  isLoadingRepo: boolean;
  isVerifyingEntry?: boolean;
  isAnalyzingSubFunctions?: boolean;
  onSelectFileByPath?: (filePath: string) => void;
}

interface StepInfo {
  log: WorkLogItem;
  stepNumber: string;
  stepTitle: string;
  taskType: string;
  hasAi: boolean;
  model?: string;
  requestPayload?: any;
  responsePayload?: any;
  hasFileList?: boolean;
  verifiedResult?: any;
  cacheStatus?: 'hit' | 'miss';
  cacheKey?: string;
}

export const WorkLogPanel: React.FC<WorkLogPanelProps> = ({
  logs,
  aiRequest,
  aiResponse,
  entryPayloads = [],
  subFunctionPayloads = [],
  moduleAnalysis = null,
  codeFiles = [],
  isAnalyzingAI,
  isLoadingRepo,
  isVerifyingEntry = false,
  isAnalyzingSubFunctions = false,
  onSelectFileByPath,
}) => {
  // Main compact panel states
  const [isPanelExpanded, setIsPanelExpanded] = useState(true);
  const [isFilesListOpen, setIsFilesListOpen] = useState(false);
  const [fileSearchQuery, setFileSearchQuery] = useState('');
  const [copiedFileList, setCopiedFileList] = useState(false);

  // Full-screen modal states
  const [isFullScreenModalOpen, setIsFullScreenModalOpen] = useState(false);
  const [selectedLogId, setSelectedLogId] = useState<string>('');

  // Dropdown states in full-screen modal
  const [isRequestOpen, setIsRequestOpen] = useState(true);
  const [isResponseOpen, setIsResponseOpen] = useState(true);
  const [requestViewMode, setRequestViewMode] = useState<'truncated' | 'full'>('truncated');
  const [responseViewMode, setResponseViewMode] = useState<'truncated' | 'full'>('truncated');
  const [copiedRequest, setCopiedRequest] = useState(false);
  const [copiedResponse, setCopiedResponse] = useState(false);

  // Map each log item to its structured step and associated AI/data payloads
  const steps: StepInfo[] = useMemo(() => {
    let entryIndex = 0;
    let subFuncIndex = 0;

    return logs.map((log) => {
      if (log.type === 'github_check') {
        return {
          log,
          stepNumber: '步骤 1',
          stepTitle: 'GitHub 仓库校验与元信息拉取',
          taskType: '基础元信息检索',
          hasAi: false,
        };
      }
      if (log.type === 'file_count') {
        return {
          log,
          stepNumber: '步骤 2',
          stepTitle: 'Git Tree 文件树遍历与统计',
          taskType: '全量结构检索',
          hasAi: false,
        };
      }
      if (log.type === 'filter') {
        return {
          log,
          stepNumber: '步骤 3',
          stepTitle: '非代码过滤规则执行',
          taskType: '核心文件清洗',
          hasAi: false,
          hasFileList: true,
        };
      }
      if (log.type === 'ai_analysis') {
        return {
          log,
          stepNumber: '步骤 4',
          stepTitle: 'AI 项目架构全量分析',
          taskType: '多维架构智能推断',
          hasAi: true,
          model: 'gemini-3.8-flash',
          requestPayload: aiRequest,
          responsePayload: aiResponse,
        };
      }
      if (log.type === 'entry_verification') {
        entryIndex += 1;
        // Try to match candidate payload by path in log title or summary
        let matchedPayload = entryPayloads.find(
          (p) => log.title.includes(p.candidatePath) || log.summary.includes(p.candidatePath)
        );
        if (!matchedPayload && entryPayloads.length >= entryIndex) {
          matchedPayload = entryPayloads[entryIndex - 1];
        }

        const candidateName = matchedPayload?.candidatePath || log.title.split(': ').pop() || '候选入口';

        return {
          log,
          stepNumber: `步骤 5.${entryIndex}`,
          stepTitle: `主入口研判: ${candidateName}`,
          taskType: '入口候选深度研判',
          hasAi: true,
          model: 'gemini-3-flash-preview',
          requestPayload: matchedPayload?.aiRequest,
          responsePayload: matchedPayload?.aiResponse,
          verifiedResult: matchedPayload?.result,
        };
      }
      if (log.type === 'subfunction_analysis') {
        subFuncIndex += 1;
        const matchedPayload = findSubFunctionPayloadForLog(log, subFunctionPayloads);

        const funcName = matchedPayload?.parentFunction || '关键子函数';

        return {
          log,
          stepNumber: `步骤 6.${subFuncIndex}`,
          stepTitle: `关键子函数拓扑推演: ${funcName}()`,
          taskType: '函数调用链分析',
          hasAi: true,
          model: 'gemini-3-flash-preview',
          requestPayload: matchedPayload?.aiRequest || log.details?.aiRequest,
          responsePayload: matchedPayload?.aiResponse || log.details?.aiResponse,
          verifiedResult: matchedPayload?.result,
          cacheStatus: matchedPayload?.cacheStatus || log.details?.cacheStatus,
          cacheKey: matchedPayload?.cacheKey || log.details?.cacheKey,
        };
      }
      if (log.type === 'module_analysis') {
        return {
          log,
          stepNumber: '步骤 7',
          stepTitle: 'AI 函数功能模块划分',
          taskType: '全景节点模块归类',
          hasAi: true,
          model: 'gemini-3-flash-preview',
          requestPayload: moduleAnalysis?.aiRequest,
          responsePayload: moduleAnalysis?.aiResponse,
          verifiedResult: moduleAnalysis?.modules,
        };
      }

      return {
        log,
        stepNumber: '工序步骤',
        stepTitle: log.title,
        taskType: '常规执行',
        hasAi: false,
      };
    });
  }, [logs, aiRequest, aiResponse, entryPayloads, subFunctionPayloads, moduleAnalysis]);

  // Selected step for detail view in full-screen modal
  const activeStep = useMemo(() => {
    if (steps.length === 0) return null;
    if (selectedLogId) {
      const found = steps.find((s) => s.log.id === selectedLogId);
      if (found) return found;
    }
    // Default to the last AI-enabled step, or the last completed step, or the first step
    const lastAiStep = [...steps].reverse().find((s) => s.hasAi && (s.requestPayload || s.responsePayload));
    if (lastAiStep) return lastAiStep;
    return steps[steps.length - 1] || steps[0];
  }, [steps, selectedLogId]);

  // JSON strings for the currently active step
  const activeRequestJson = useMemo(() => {
    if (!activeStep?.requestPayload) {
      return isAnalyzingAI || isVerifyingEntry || isAnalyzingSubFunctions
        ? '{\n  "status": "pending",\n  "message": "当前步骤的 AI 请求正在封装或已在流式传输..."\n}'
        : '{\n  "message": "该步骤暂无请求报文或未触发 AI 调用"\n}';
    }
    const data =
      requestViewMode === 'truncated'
        ? truncateJsonFields(activeStep.requestPayload, 500)
        : activeStep.requestPayload;
    try {
      return JSON.stringify(data, null, 2);
    } catch {
      return String(data);
    }
  }, [activeStep, requestViewMode, isAnalyzingAI, isVerifyingEntry, isAnalyzingSubFunctions]);

  const activeResponseJson = useMemo(() => {
    if (!activeStep?.responsePayload) {
      return isAnalyzingAI || isVerifyingEntry || isAnalyzingSubFunctions
        ? '{\n  "status": "pending",\n  "message": "AI 模型正在分析计算当前步骤的响应数据，请稍候..."\n}'
        : '{\n  "message": "AI 尚未调用或该步骤未返回响应报文"\n}';
    }
    const data =
      responseViewMode === 'truncated'
        ? truncateJsonFields(activeStep.responsePayload, 500)
        : activeStep.responsePayload;
    try {
      return JSON.stringify(data, null, 2);
    } catch {
      return String(data);
    }
  }, [activeStep, responseViewMode, isAnalyzingAI, isVerifyingEntry, isAnalyzingSubFunctions]);

  // Copy handlers
  const handleCopyRequest = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!activeStep?.requestPayload) return;
    navigator.clipboard.writeText(JSON.stringify(activeStep.requestPayload, null, 2));
    setCopiedRequest(true);
    setTimeout(() => setCopiedRequest(false), 2000);
  };

  const handleCopyResponse = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!activeStep?.responsePayload) return;
    navigator.clipboard.writeText(JSON.stringify(activeStep.responsePayload, null, 2));
    setCopiedResponse(true);
    setTimeout(() => setCopiedResponse(false), 2000);
  };

  const handleCopyFileList = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (codeFiles.length === 0) return;
    navigator.clipboard.writeText(codeFiles.join('\n'));
    setCopiedFileList(true);
    setTimeout(() => setCopiedFileList(false), 2000);
  };

  // Filtered code files based on search query
  const searchedCodeFiles = useMemo(() => {
    if (!fileSearchQuery.trim()) return codeFiles;
    const q = fileSearchQuery.toLowerCase().trim();
    return codeFiles.filter((path) => path.toLowerCase().includes(q));
  }, [codeFiles, fileSearchQuery]);

  // Helper icons
  const getLogIcon = (type: string, status: string) => {
    if (status === 'pending') {
      return <div className="w-3.5 h-3.5 border-2 border-sky-400/30 border-t-sky-400 rounded-full animate-spin shrink-0" />;
    }
    if (status === 'error') {
      return <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
    }
    switch (type) {
      case 'github_check':
        return <Github className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
      case 'file_count':
        return <FileCode className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      case 'filter':
        return <Filter className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
      case 'ai_analysis':
        return <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
      case 'entry_verification':
        if (status === 'success') {
          return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
        }
        if (status === 'warning') {
          return <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
        }
        return <Target className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
      case 'subfunction_analysis':
        return <Network className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
      default:
        return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    }
  };

  const completedCount = logs.filter((l) => l.status === 'success').length;
  const hasError = logs.some((l) => l.status === 'error');
  const isBusy = isLoadingRepo || isAnalyzingAI || isVerifyingEntry || isAnalyzingSubFunctions;

  // Escape listener for modal
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullScreenModalOpen) {
        setIsFullScreenModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullScreenModalOpen]);

  // Navigate between steps in full screen
  const currentStepIndex = steps.findIndex((s) => s.log.id === activeStep?.log.id);
  const handlePrevStep = () => {
    if (currentStepIndex > 0) {
      setSelectedLogId(steps[currentStepIndex - 1].log.id);
    }
  };
  const handleNextStep = () => {
    if (currentStepIndex < steps.length - 1) {
      setSelectedLogId(steps[currentStepIndex + 1].log.id);
    }
  };

  return (
    <>
      {/* 1. 常规左侧面板 (未全屏)：只展示执行工序与过滤后文件清单，AI报文不在本面板单独显示 */}
      <div
        id="work-log-panel"
        className="bg-slate-950/90 border border-slate-800/90 rounded-xl overflow-hidden shadow-md text-slate-200 transition"
      >
        {/* Panel Header */}
        <div className="px-3 py-2.5 bg-slate-900/80 border-b border-slate-800/80 flex items-center justify-between select-none">
          <div
            className="flex items-center gap-2 cursor-pointer min-w-0"
            onClick={() => setIsPanelExpanded(!isPanelExpanded)}
          >
            <div className="w-5 h-5 rounded-md bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
              <Activity className="w-3 h-3" />
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-semibold text-slate-100 truncate">工作日志</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded font-mono border shrink-0 ${
                  hasError
                    ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                    : logs.length > 0 && completedCount === logs.length
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                }`}
              >
                {completedCount}/{logs.length} 完成
              </span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${isBusy ? 'bg-sky-500/10 text-sky-300 border-sky-500/30' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'}`}>
                {isBusy ? '工作中' : '工作流结束'}
              </span>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isBusy && (
              <span className="flex items-center gap-1 text-[10px] text-sky-400 font-mono mr-1">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                <span className="hidden sm:inline">
                  {isAnalyzingSubFunctions
                    ? '拓扑推演中'
                    : isVerifyingEntry
                    ? '入口研判中'
                    : isAnalyzingAI
                    ? 'AI 分析中'
                    : '检索中'}
                </span>
              </span>
            )}

            {/* 全屏按钮：进入全屏后才展示各步骤对应的 AI 报文与全景视图 */}
            <button
              id="btn-open-fullscreen-worklog"
              type="button"
              onClick={() => {
                // Preselect active AI step if available
                if (activeStep) setSelectedLogId(activeStep.log.id);
                setIsFullScreenModalOpen(true);
              }}
              className="p-1 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-800 transition"
              title="全屏弹窗展示工作日志（含各工序 AI 请求与响应报文详情）"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            {/* 折叠/展开面板 */}
            <button
              type="button"
              onClick={() => setIsPanelExpanded(!isPanelExpanded)}
              className="p-1 text-slate-400 hover:text-slate-200 transition rounded hover:bg-slate-800"
              title={isPanelExpanded ? '收起工作日志' : '展开工作日志'}
            >
              {isPanelExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Expanded Content */}
        {isPanelExpanded && (
          <div className="p-3 space-y-3">
            {/* Key Operations Log List */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-800">
              {steps.map((step) => (
                <div
                  key={step.log.id}
                  onClick={() => {
                    setSelectedLogId(step.log.id);
                    setIsFullScreenModalOpen(true);
                  }}
                  className="p-2 rounded-lg bg-slate-900/60 border border-slate-800/70 hover:border-slate-700/80 hover:bg-slate-900/90 transition text-xs space-y-1 cursor-pointer group"
                  title="点击打开全屏视图查看该步骤详情与对应报文"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {getLogIcon(step.log.type, step.log.status)}
                      <span className="text-[10px] font-mono text-sky-400/80 shrink-0 font-semibold">
                        {step.stepNumber}
                      </span>
                      <span className="font-medium text-slate-200 text-[11px] truncate group-hover:text-sky-300 transition">
                        {step.stepTitle}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {step.hasAi && (
                        <span className="text-[9px] px-1 py-0.2 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 font-mono">
                          AI
                        </span>
                      )}
                      <span className="text-[10px] text-slate-500 font-mono flex items-center gap-0.5">
                        <Clock className="w-2.5 h-2.5" />
                        {step.log.time}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 pl-5 leading-relaxed break-words font-sans">
                    {step.log.summary}
                  </p>
                </div>
              ))}
            </div>

            {/* 过滤后的文件清单组件 */}
            {codeFiles.length > 0 && (
              <div className="pt-2 border-t border-slate-800/80">
                <div
                  className="w-full flex items-center justify-between p-2 rounded-lg bg-slate-900/70 border border-slate-800 hover:border-slate-700 transition cursor-pointer select-none"
                  onClick={() => setIsFilesListOpen(!isFilesListOpen)}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ListFilter className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="text-[11px] font-medium text-indigo-300">过滤后的文件清单</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-mono">
                      {codeFiles.length} 个文件
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleCopyFileList}
                      className="p-1 rounded text-slate-400 hover:text-indigo-300 hover:bg-slate-800 transition"
                      title="复制过滤后的全部文件路径"
                    >
                      {copiedFileList ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    </button>
                    {isFilesListOpen ? (
                      <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </div>

                {isFilesListOpen && (
                  <div className="mt-1.5 p-2 rounded-lg bg-slate-900/90 border border-slate-800 space-y-2">
                    {/* Search inside filtered files */}
                    <div className="relative">
                      <Search className="w-3 h-3 text-slate-400 absolute left-2 top-2" />
                      <input
                        type="text"
                        value={fileSearchQuery}
                        onChange={(e) => setFileSearchQuery(e.target.value)}
                        placeholder="搜索过滤后文件路径..."
                        className="w-full pl-6 pr-2 py-1 text-[11px] rounded bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    {/* Files list */}
                    <div className="max-h-48 overflow-y-auto space-y-0.5 scrollbar-thin scrollbar-thumb-slate-800">
                      {searchedCodeFiles.length === 0 ? (
                        <p className="text-[10px] text-slate-500 py-2 text-center">无匹配的文件</p>
                      ) : (
                        searchedCodeFiles.map((path) => (
                          <div
                            key={path}
                            onClick={() => onSelectFileByPath?.(path)}
                            className="flex items-center justify-between gap-1.5 px-2 py-1 rounded hover:bg-slate-800/80 cursor-pointer text-[10px] font-mono text-slate-300 transition group"
                            title="点击在右侧代码面板中直接查看"
                          >
                            <span className="truncate group-hover:text-sky-300">{path}</span>
                            <span className="text-[9px] px-1 rounded bg-slate-800 text-slate-400 opacity-0 group-hover:opacity-100 transition shrink-0">
                              查看
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. 工作日志全屏视图：明确标识出请求调用与响应在流程中的对应步骤 */}
      {isFullScreenModalOpen && (
        <div
          id="worklog-fullscreen-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-sm"
          onClick={() => setIsFullScreenModalOpen(false)}
        >
          <div
            className="relative w-full max-w-6xl h-[90vh] bg-slate-950 border border-slate-800 rounded-2xl flex flex-col shadow-2xl overflow-hidden text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="shrink-0 px-5 py-3.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-100">工作日志全屏视图</h2>
                    <span
                      className={`text-xs px-2 py-0.5 rounded font-mono border ${
                        hasError
                          ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                          : logs.length > 0 && completedCount === logs.length
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                      }`}
                    >
                      {completedCount}/{logs.length} 项流程已完成
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    步骤与 AI 请求响应完全联动：在左侧选择对应工序，即可在右侧查看该步骤关联的报文详情
                  </p>
                </div>
              </div>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => setIsFullScreenModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                title="关闭弹窗 (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: Two Columns */}
            <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-0 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
              {/* Left Column: Full Workflow Steps List (5 cols) */}
              <div className="lg:col-span-5 h-full overflow-y-auto p-4 space-y-3 scrollbar-thin scrollbar-thumb-slate-800 bg-slate-950/40">
                <div className="flex items-center justify-between pb-1">
                  <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-sky-400" />
                    流程执行步骤 ({steps.length})
                  </span>
                  <span className="text-[11px] text-slate-500">点击选中查看对应步骤数据</span>
                </div>

                <div className="space-y-2.5">
                  {steps.map((step) => {
                    const isSelected = activeStep?.log.id === step.log.id;
                    return (
                      <div
                        key={step.log.id}
                        onClick={() => setSelectedLogId(step.log.id)}
                        className={`p-3 rounded-xl border transition cursor-pointer select-none space-y-1.5 relative ${
                          isSelected
                            ? 'bg-sky-950/30 border-sky-500/60 shadow-lg ring-1 ring-sky-500/30'
                            : 'bg-slate-900/70 border-slate-800 hover:border-slate-700 hover:bg-slate-900'
                        }`}
                      >
                        {/* Selected Indicator Strip */}
                        {isSelected && (
                          <div className="absolute left-0 top-3 bottom-3 w-1 bg-sky-500 rounded-r" />
                        )}

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {getLogIcon(step.log.type, step.log.status)}
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold shrink-0 ${
                                isSelected
                                  ? 'bg-sky-500 text-slate-950'
                                  : 'bg-slate-800 text-sky-300 border border-slate-700'
                              }`}
                            >
                              {step.stepNumber}
                            </span>
                            <span
                              className={`font-semibold text-xs truncate ${
                                isSelected ? 'text-sky-200' : 'text-slate-200'
                              }`}
                            >
                              {step.stepTitle}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 font-mono shrink-0 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {step.log.time}
                          </span>
                        </div>

                        <p className="text-xs text-slate-300 pl-6 leading-relaxed font-sans">{step.log.summary}</p>

                        {/* Step Badges and AI Indicator */}
                        <div className="pl-6 pt-1 flex items-center gap-2 flex-wrap text-[10px]">
                          {step.hasAi ? (
                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 font-mono">
                              <Sparkles className="w-2.5 h-2.5 text-sky-400" />
                              AI 交互步骤 ({step.model})
                            </span>
                          ) : step.hasFileList ? (
                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-mono">
                              <ListFilter className="w-2.5 h-2.5" />
                              含过滤后文件清单
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                              {step.taskType}
                            </span>
                          )}

                          {isSelected ? (
                            <span className="ml-auto text-sky-400 font-medium flex items-center gap-0.5">
                              正在查看 <ArrowRight className="w-3 h-3" />
                            </span>
                          ) : (
                            <span className="ml-auto text-slate-500 group-hover:text-slate-400 flex items-center gap-0.5">
                              点击查看报文 <ChevronRight className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Step Detail & Associated AI Payloads View (7 cols) */}
              <div className="lg:col-span-7 h-full overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-slate-800 bg-slate-950/60">
                {activeStep ? (
                  <>
                    {/* Active Step Context Banner: 明确指出对应流程中的哪一步 */}
                    <div className="p-3.5 rounded-xl bg-slate-900/90 border border-sky-500/30 space-y-2 shadow-md">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-sky-500 text-slate-950 shrink-0">
                            {activeStep.stepNumber}
                          </span>
                          <h3 className="text-sm font-bold text-slate-100 truncate">
                            {activeStep.stepTitle}
                          </h3>
                        </div>

                        {/* Step Navigation buttons */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={handlePrevStep}
                            disabled={currentStepIndex <= 0}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs disabled:opacity-30 disabled:pointer-events-none transition"
                            title="查看上一步骤"
                          >
                            上一步
                          </button>
                          <span className="text-[11px] text-slate-500 font-mono px-1">
                            {currentStepIndex + 1}/{steps.length}
                          </span>
                          <button
                            type="button"
                            onClick={handleNextStep}
                            disabled={currentStepIndex >= steps.length - 1}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs disabled:opacity-30 disabled:pointer-events-none transition"
                            title="查看下一步骤"
                          >
                            下一步
                          </button>
                        </div>
                      </div>

                      {/* Step metadata info */}
                      <div className="flex items-center gap-3 text-xs text-slate-400 pt-1 border-t border-slate-800/80 flex-wrap">
                        <span className="flex items-center gap-1 font-mono">
                          <Clock className="w-3.5 h-3.5 text-slate-500" />
                          工序时间: {activeStep.log.time}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Info className="w-3.5 h-3.5 text-slate-500" />
                          工序分类: {activeStep.taskType}
                        </span>
                        {activeStep.hasAi && (
                          <>
                            <span>•</span>
                            <span className="flex items-center gap-1 text-sky-400 font-mono">
                              <Sparkles className="w-3.5 h-3.5" />
                              {activeStep.cacheStatus === 'hit' ? '原始调用模型' : '调用模型'}: {activeStep.model}
                            </span>
                          </>
                        )}
                        {activeStep.cacheStatus && (
                          <span
                            className={`px-2 py-0.5 rounded border font-medium ${activeStep.cacheStatus === 'hit'
                              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                              : 'bg-amber-500/10 text-amber-300 border-amber-500/30'}`}
                            title={activeStep.cacheKey}
                          >
                            {activeStep.cacheStatus === 'hit' ? '缓存命中，本次未调用 AI' : '缓存未命中'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed font-sans pt-0.5">
                        {activeStep.log.summary}
                      </p>
                    </div>

                    {/* Case 1: If current step has AI Payloads, show the two split dropdowns for THIS STEP */}
                    {activeStep.hasAi ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                          <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                            <Code2 className="w-4 h-4 text-sky-400" />
                            当前步骤 AI 调用报文详情：
                          </span>
                          <span className="text-[11px] font-mono text-slate-400">
                            对应阶段：{activeStep.stepNumber} - {activeStep.taskType}
                          </span>
                        </div>

                        {/* 下拉组件 1: 当前步骤的 AI 调用请求 (Request) */}
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-sm">
                          <div
                            className="p-3 bg-slate-900/95 flex items-center justify-between cursor-pointer select-none hover:bg-slate-900 transition"
                            onClick={() => setIsRequestOpen(!isRequestOpen)}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-5 h-5 rounded bg-sky-500/10 text-sky-400 flex items-center justify-center shrink-0">
                                <Send className="w-3 h-3" />
                              </div>
                              <span className="text-xs font-semibold text-sky-300 truncate">
                                【{activeStep.stepNumber}】AI 调用请求 (Request)
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono shrink-0">
                                {activeStep.model}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={handleCopyRequest}
                                disabled={!activeStep.requestPayload}
                                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1 transition disabled:opacity-30"
                                title="复制请求 JSON"
                              >
                                {copiedRequest ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                <span>复制</span>
                              </button>
                              {isRequestOpen ? (
                                <ChevronUp className="w-4 h-4 text-slate-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                          </div>

                          {isRequestOpen && (
                            <div className="p-3 border-t border-slate-800 space-y-2 bg-slate-950">
                              <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>当前工序发送的参数、系统提示词与上下文文件</span>
                                <button
                                  type="button"
                                  onClick={() => setRequestViewMode(requestViewMode === 'truncated' ? 'full' : 'truncated')}
                                  className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-white text-[11px]"
                                >
                                  {requestViewMode === 'truncated' ? '展开全文字段' : '安全截断 (500字)'}
                                </button>
                              </div>
                              <pre className="p-3 rounded-lg bg-slate-900/90 text-xs font-mono text-slate-200 max-h-72 overflow-y-auto whitespace-pre-wrap break-all leading-relaxed scrollbar-thin scrollbar-thumb-slate-800 border border-slate-800/80">
                                {activeRequestJson}
                              </pre>
                            </div>
                          )}
                        </div>

                        {/* 下拉组件 2: 当前步骤的 AI 调用响应 (Response) */}
                        <div className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-sm">
                          <div
                            className="p-3 bg-slate-900/95 flex items-center justify-between cursor-pointer select-none hover:bg-slate-900 transition"
                            onClick={() => setIsResponseOpen(!isResponseOpen)}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-5 h-5 rounded bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                                <Sparkles className="w-3 h-3" />
                              </div>
                              <span className="text-xs font-semibold text-emerald-300 truncate">
                                【{activeStep.stepNumber}】AI 调用响应 (Response)
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-mono shrink-0 ${
                                  activeStep.responsePayload
                                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {activeStep.responsePayload ? '响应成功' : isBusy ? '生成中...' : '未调用'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={handleCopyResponse}
                                disabled={!activeStep.responsePayload}
                                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1 transition disabled:opacity-30"
                                title="复制响应 JSON"
                              >
                                {copiedResponse ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                <span>复制</span>
                              </button>
                              {isResponseOpen ? (
                                <ChevronUp className="w-4 h-4 text-slate-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                          </div>

                          {isResponseOpen && (
                            <div className="p-3 border-t border-slate-800 space-y-2 bg-slate-950">
                              <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>AI 模型针对当前步骤返回的结构化输出</span>
                                <button
                                  type="button"
                                  onClick={() => setResponseViewMode(responseViewMode === 'truncated' ? 'full' : 'truncated')}
                                  className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-white text-[11px]"
                                >
                                  {responseViewMode === 'truncated' ? '展开全文字段' : '安全截断 (500字)'}
                                </button>
                              </div>
                              <pre className="p-3 rounded-lg bg-slate-900/90 text-xs font-mono text-emerald-200 max-h-72 overflow-y-auto whitespace-pre-wrap break-all leading-relaxed scrollbar-thin scrollbar-thumb-slate-800 border border-slate-800/80">
                                {activeResponseJson}
                              </pre>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : activeStep.hasFileList ? (
                      /* Case 2: If current step is filter files (Step 3) */
                      <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <ListFilter className="w-4 h-4 text-indigo-400" />
                            <span className="text-xs font-semibold text-indigo-200">
                              【{activeStep.stepNumber}】过滤后的核心代码文件清单
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-mono">
                              保留 {codeFiles.length} 个文件
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleCopyFileList}
                            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-indigo-600/30 text-slate-300 hover:text-indigo-200 border border-slate-700 text-xs flex items-center gap-1.5 transition"
                            title="复制过滤后全部文件路径"
                          >
                            {copiedFileList ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>复制全部清单</span>
                          </button>
                        </div>

                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                          <input
                            type="text"
                            value={fileSearchQuery}
                            onChange={(e) => setFileSearchQuery(e.target.value)}
                            placeholder="快速检索保留的核心文件路径..."
                            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                          />
                        </div>

                        <div className="max-h-80 overflow-y-auto space-y-1 scrollbar-thin scrollbar-thumb-slate-800 border border-slate-800/80 rounded-lg p-2 bg-slate-950/60">
                          {searchedCodeFiles.length === 0 ? (
                            <p className="text-xs text-slate-500 py-4 text-center">无匹配的代码文件</p>
                          ) : (
                            searchedCodeFiles.map((path) => (
                              <div
                                key={path}
                                onClick={() => {
                                  onSelectFileByPath?.(path);
                                  setIsFullScreenModalOpen(false);
                                }}
                                className="flex items-center justify-between gap-2 px-2.5 py-1 rounded hover:bg-slate-800 cursor-pointer text-xs font-mono text-slate-300 transition group"
                                title="点击关闭弹窗并在右侧代码区查看"
                              >
                                <span className="truncate group-hover:text-sky-300">{path}</span>
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 group-hover:bg-sky-600 text-slate-400 group-hover:text-white transition shrink-0">
                                  定位查看
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    ) : (
                      /* Case 3: Standard non-AI step (Steps 1 & 2) */
                      <div className="p-6 rounded-xl bg-slate-900/50 border border-slate-800 space-y-3 text-center">
                        <div className="w-10 h-10 rounded-full bg-slate-800 mx-auto flex items-center justify-center text-slate-400">
                          {getLogIcon(activeStep.log.type, activeStep.log.status)}
                        </div>
                        <h4 className="text-sm font-semibold text-slate-200">
                          【{activeStep.stepNumber}】{activeStep.stepTitle}
                        </h4>
                        <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                          该步骤为前端与 GitHub REST API 直接交互工序，主要负责元数据校验与全量文件结构遍历，不消耗 AI Token。
                        </p>
                        <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 text-left text-xs font-mono text-slate-300 max-w-md mx-auto">
                          <div>工序类型: {activeStep.taskType}</div>
                          <div>执行状态: {activeStep.log.status}</div>
                          <div>完成时间: {activeStep.log.time}</div>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                    请在左侧选择需要查看的流程工序步骤
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
