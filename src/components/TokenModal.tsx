import React, { useState } from 'react';
import { Key, X, Check, ExternalLink, ShieldCheck, AlertCircle } from 'lucide-react';

interface TokenModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string;
  onSaveToken: (newToken: string) => void;
}

export const TokenModal: React.FC<TokenModalProps> = ({
  isOpen,
  onClose,
  token,
  onSaveToken,
}) => {
  const [val, setVal] = useState(token);

  if (!isOpen) return null;

  const handleSave = () => {
    onSaveToken(val.trim());
    onClose();
  };

  const handleClear = () => {
    setVal('');
    onSaveToken('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center">
              <Key className="w-4 h-4" />
            </div>
            <h3 className="text-base font-semibold text-slate-100">GitHub API 访问配置</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          GitHub 对未授权的公共 API 请求有每小时 60 次的调用限制。配置 Personal Access Token (PAT) 即可将限额提升至 <strong>5,000 次/小时</strong>，并可畅享分析大型项目。
        </p>

        <div className="space-y-1.5">
          <label htmlFor="modal-token-input" className="text-xs font-medium text-slate-300">
            Personal Access Token (PAT)
          </label>
          <input
            id="modal-token-input"
            type="password"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            placeholder="例如: ghp_xxxxxxxxxxxxxxxxxxxx"
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
          />
        </div>

        <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 text-[11px] text-slate-400 space-y-1">
          <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>安全提示</span>
          </div>
          <p>
            Token 仅保存在您本地浏览器的 LocalStorage 中，直接调用 GitHub 官方接口，绝不会被上传到任何第三方服务器。您只需要创建一个<strong>无需任何写权限 (Read-Only)</strong> 的公开访问 Token 即可。
          </p>
          <a
            href="https://github.com/settings/tokens/new"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sky-400 hover:underline pt-1"
          >
            前往 GitHub 生成 Token <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          {token && (
            <button
              type="button"
              onClick={handleClear}
              className="px-3 py-1.5 text-xs text-rose-400 hover:bg-rose-500/10 rounded-lg transition"
            >
              清除已存 Token
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-2 text-xs font-medium text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition shadow-md flex items-center gap-1"
          >
            <Check className="w-3.5 h-3.5" />
            <span>保存配置</span>
          </button>
        </div>
      </div>
    </div>
  );
};
