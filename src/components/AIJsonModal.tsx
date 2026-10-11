import React, { useState, useMemo } from 'react';
import {
  X,
  Copy,
  Check,
  Maximize2,
  Code2,
  FileText,
  AlertCircle,
  Minimize2,
  Layers,
} from 'lucide-react';
import { truncateJsonFields } from '../utils/ai';

interface AIJsonModalProps {
  isOpen: boolean;
  onClose: () => void;
  aiRequest: any;
  aiResponse: any;
  initialTab?: 'request' | 'response';
  title?: string;
  subtitle?: string;
}

export const AIJsonModal: React.FC<AIJsonModalProps> = ({
  isOpen,
  onClose,
  aiRequest,
  aiResponse,
  initialTab = 'request',
  title = 'AI 调用报文详情',
  subtitle,
}) => {
  const [activeTab, setActiveTab] = useState<'request' | 'response'>(initialTab);
  const [viewMode, setViewMode] = useState<'truncated' | 'full'>('truncated');
  const [copied, setCopied] = useState(false);

  // Sync initial tab when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Close on Escape key
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const rawData = activeTab === 'request' ? aiRequest : aiResponse;

  // Process data based on truncation toggle
  const displayData = useMemo(() => {
    if (!rawData) return null;
    if (viewMode === 'truncated') {
      return truncateJsonFields(rawData, 500);
    }
    return rawData;
  }, [rawData, viewMode]);

  const jsonString = useMemo(() => {
    if (!displayData) return '{\n  "message": "暂无数据"\n}';
    try {
      return JSON.stringify(displayData, null, 2);
    } catch {
      return String(displayData);
    }
  }, [displayData]);

  const handleCopy = () => {
    if (!rawData) return;
    const textToCopy = JSON.stringify(viewMode === 'truncated' ? displayData : rawData, null, 2);
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div
      id="ai-json-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        id="ai-json-modal-container"
        className="relative w-full max-w-5xl h-[85vh] bg-slate-950 border border-slate-800 rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-scale-in text-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="shrink-0 px-4 py-3.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
                <span className="text-[11px] px-2 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 font-mono">
                  JSON 结构化视图
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {subtitle || '可独立查看 AI 请求载荷与响应报文，长字段超过 500 字符已做安全截断并标注剩余字节数。'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              id="btn-close-ai-modal"
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
              title="关闭窗口 (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Toolbar & Tab Controls */}
        <div className="shrink-0 px-4 py-2.5 bg-slate-900/50 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          {/* Tabs: Request vs Response (Separated) */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800">
            <button
              id="tab-btn-ai-request"
              type="button"
              onClick={() => setActiveTab('request')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition ${
                activeTab === 'request'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>AI 请求内容 (Request)</span>
            </button>

            <button
              id="tab-btn-ai-response"
              type="button"
              onClick={() => setActiveTab('response')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition ${
                activeTab === 'response'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>AI 响应内容 (Response)</span>
            </button>
          </div>

          {/* View Mode & Actions */}
          <div className="flex items-center gap-2">
            {/* Toggle truncation mode */}
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('truncated')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                  viewMode === 'truncated'
                    ? 'bg-slate-800 text-sky-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="对超过 500 字符的字段进行截断展示"
              >
                500 字符截断模式
              </button>
              <button
                type="button"
                onClick={() => setViewMode('full')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                  viewMode === 'full'
                    ? 'bg-slate-800 text-sky-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="展示完整无截断的原始 JSON"
              >
                完整无截断模式
              </button>
            </div>

            {/* Copy Button */}
            <button
              id="btn-copy-json-modal"
              type="button"
              onClick={handleCopy}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition border border-slate-700"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">已复制!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>复制 JSON</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Truncation notice tip */}
        {viewMode === 'truncated' && (
          <div className="shrink-0 px-4 py-1.5 bg-amber-500/10 border-b border-amber-500/20 text-[11px] text-amber-300/90 flex items-center gap-1.5 font-mono">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              已应用规则：JSON 中长度超过 500 字符的字段已截取前 500 字符，并以“··· (后续还有 X 字节)”标记后续字节大小。
            </span>
          </div>
        )}

        {/* Code View Body */}
        <div className="flex-1 overflow-auto p-4 bg-slate-950 font-mono text-xs text-slate-200 leading-relaxed scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
          {displayData ? (
            <pre className="whitespace-pre font-mono select-text selection:bg-sky-500/30">
              {jsonString}
            </pre>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-2">
              <Code2 className="w-8 h-8 text-slate-700" />
              <p>暂无该环节的调用数据</p>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="shrink-0 px-4 py-2 bg-slate-900/90 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-500 font-mono">
          <span>模式: {viewMode === 'truncated' ? '500字符截断展示' : '完整原始输出'}</span>
          <span>按 Esc 或点击遮罩层可直接关闭</span>
        </div>
      </div>
    </div>
  );
};
