import React from 'react';
import {
  Folder,
  FolderOpen,
  FileCode,
  FileText,
  FileJson,
  FileSpreadsheet,
  FileImage,
  FileCog,
  FileLock,
  FileArchive,
  Database,
  Terminal,
  File,
} from 'lucide-react';

interface FileIconProps {
  name: string;
  type: 'blob' | 'tree';
  isOpen?: boolean;
  className?: string;
}

export const FileIcon: React.FC<FileIconProps> = ({ name, type, isOpen, className = 'w-4 h-4' }) => {
  if (type === 'tree') {
    if (isOpen) {
      return <FolderOpen className={`${className} text-amber-500 shrink-0`} />;
    }
    return <Folder className={`${className} text-amber-500 shrink-0`} />;
  }

  const lower = name.toLowerCase();
  const ext = lower.split('.').pop() || '';

  // Specific configuration files
  if (lower === 'package.json' || lower === 'package-lock.json' || lower === 'yarn.lock' || lower === 'pnpm-lock.yaml') {
    return <FileCog className={`${className} text-rose-500 shrink-0`} />;
  }
  if (lower === 'dockerfile' || lower === 'docker-compose.yml') {
    return <FileCog className={`${className} text-blue-500 shrink-0`} />;
  }
  if (lower.startsWith('.env')) {
    return <FileLock className={`${className} text-amber-600 shrink-0`} />;
  }
  if (lower === 'license' || lower === 'license.md' || lower === 'license.txt') {
    return <FileText className={`${className} text-emerald-500 shrink-0`} />;
  }

  // Extensions
  switch (ext) {
    case 'ts':
    case 'tsx':
      return <FileCode className={`${className} text-blue-500 shrink-0`} />;
    case 'js':
    case 'jsx':
    case 'mjs':
    case 'cjs':
      return <FileCode className={`${className} text-yellow-500 shrink-0`} />;
    case 'py':
      return <FileCode className={`${className} text-emerald-500 shrink-0`} />;
    case 'rs':
      return <FileCode className={`${className} text-orange-600 shrink-0`} />;
    case 'go':
      return <FileCode className={`${className} text-cyan-500 shrink-0`} />;
    case 'java':
    case 'kt':
    case 'kts':
      return <FileCode className={`${className} text-amber-600 shrink-0`} />;
    case 'c':
    case 'cpp':
    case 'h':
    case 'hpp':
    case 'cs':
      return <FileCode className={`${className} text-indigo-500 shrink-0`} />;
    case 'html':
    case 'vue':
    case 'svelte':
      return <FileCode className={`${className} text-rose-500 shrink-0`} />;
    case 'css':
    case 'scss':
    case 'sass':
    case 'less':
      return <FileCode className={`${className} text-pink-500 shrink-0`} />;
    case 'json':
      return <FileJson className={`${className} text-amber-500 shrink-0`} />;
    case 'md':
    case 'markdown':
    case 'txt':
    case 'rst':
      return <FileText className={`${className} text-slate-500 shrink-0`} />;
    case 'yml':
    case 'yaml':
    case 'toml':
    case 'ini':
      return <FileCog className={`${className} text-purple-500 shrink-0`} />;
    case 'sql':
      return <Database className={`${className} text-teal-500 shrink-0`} />;
    case 'sh':
    case 'bash':
    case 'zsh':
      return <Terminal className={`${className} text-emerald-600 shrink-0`} />;
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'svg':
    case 'webp':
    case 'ico':
      return <FileImage className={`${className} text-violet-500 shrink-0`} />;
    case 'zip':
    case 'tar':
    case 'gz':
    case 'rar':
    case '7z':
      return <FileArchive className={`${className} text-stone-500 shrink-0`} />;
    case 'csv':
    case 'xlsx':
      return <FileSpreadsheet className={`${className} text-emerald-600 shrink-0`} />;
    default:
      return <File className={`${className} text-slate-400 shrink-0`} />;
  }
};
