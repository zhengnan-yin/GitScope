import React, { useState, useMemo, useCallback } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Search,
  FolderOpen,
  Folder,
  ChevronsDownUp,
  ChevronsUpDown,
  Filter,
  X,
} from 'lucide-react';
import { TreeNode } from '../types';
import { FileIcon } from './FileIcon';
import { formatBytes } from '../utils/github';

interface FileTreeProps {
  tree: TreeNode[];
  selectedPath: string | null;
  onSelectFile: (node: TreeNode) => void;
  isLoadingFile?: boolean;
}

export const FileTree: React.FC<FileTreeProps> = ({
  tree,
  selectedPath,
  onSelectFile,
  isLoadingFile,
}) => {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => {
    // Expand first level folders by default
    const set = new Set<string>();
    for (const node of tree) {
      if (node.type === 'tree') {
        set.add(node.path);
        // Also expand common folders like src/ if present
        if (node.name === 'src' && node.children) {
          for (const sub of node.children) {
            if (sub.type === 'tree') set.add(sub.path);
          }
        }
      }
    }
    return set;
  });

  const [searchFilter, setSearchFilter] = useState('');

  // Count total files and folders
  const { totalFiles, totalFolders } = useMemo(() => {
    let files = 0;
    let folders = 0;
    function count(nodes: TreeNode[]) {
      for (const n of nodes) {
        if (n.type === 'tree') {
          folders++;
          if (n.children) count(n.children);
        } else {
          files++;
        }
      }
    }
    count(tree);
    return { totalFiles: files, totalFolders: folders };
  }, [tree]);

  // Toggle single folder
  const toggleFolder = useCallback((path: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  // Expand all folders
  const expandAll = useCallback(() => {
    const all = new Set<string>();
    function collect(nodes: TreeNode[]) {
      for (const node of nodes) {
        if (node.type === 'tree') {
          all.add(node.path);
          if (node.children) collect(node.children);
        }
      }
    }
    collect(tree);
    setExpandedFolders(all);
  }, [tree]);

  // Collapse all folders
  const collapseAll = useCallback(() => {
    setExpandedFolders(new Set());
  }, []);

  // Filter tree recursively based on search query
  const filteredTree = useMemo(() => {
    const query = searchFilter.trim().toLowerCase();
    if (!query) return tree;

    function filterNodes(nodes: TreeNode[]): TreeNode[] {
      const result: TreeNode[] = [];
      for (const node of nodes) {
        if (node.type === 'tree' && node.children) {
          const matchingChildren = filterNodes(node.children);
          if (matchingChildren.length > 0 || node.name.toLowerCase().includes(query)) {
            result.push({
              ...node,
              children: matchingChildren,
            });
          }
        } else if (node.name.toLowerCase().includes(query) || node.path.toLowerCase().includes(query)) {
          result.push(node);
        }
      }
      return result;
    }

    return filterNodes(tree);
  }, [tree, searchFilter]);

  // Recursive Tree Node Renderer
  const renderNode = (node: TreeNode, depth: number = 0) => {
    const isFolder = node.type === 'tree';
    const isExpanded = expandedFolders.has(node.path) || Boolean(searchFilter.trim());
    const isSelected = selectedPath === node.path;

    return (
      <div key={node.path} className="select-none">
        <div
          id={`tree-node-${node.path.replace(/[^a-zA-Z0-9-_]/g, '_')}`}
          onClick={() => {
            if (isFolder) {
              toggleFolder(node.path);
            } else {
              onSelectFile(node);
            }
          }}
          style={{ paddingLeft: `${depth * 14 + 10}px` }}
          className={`group flex items-center gap-1.5 py-1.5 pr-2 rounded-md cursor-pointer transition-colors text-xs font-mono ${
            isSelected
              ? 'bg-sky-500/20 text-sky-300 font-medium border-l-2 border-sky-400 pl-[8px]'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-slate-100'
          }`}
        >
          {/* Caret icon for folders */}
          <div className="w-4 h-4 flex items-center justify-center shrink-0">
            {isFolder ? (
              <button
                type="button"
                onClick={(e) => toggleFolder(node.path, e)}
                className="text-slate-500 hover:text-slate-300 transition"
              >
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <span className="w-2" />
            )}
          </div>

          {/* File or Folder Icon */}
          <FileIcon name={node.name} type={node.type} isOpen={isExpanded} className="w-4 h-4" />

          {/* Node Name */}
          <span className="truncate flex-1" title={node.path}>
            {node.name}
          </span>

          {/* Optional Size Badge on hover or selection */}
          {node.size !== undefined && (
            <span className="opacity-0 group-hover:opacity-100 text-[10px] text-slate-500 font-sans shrink-0 transition-opacity">
              {formatBytes(node.size)}
            </span>
          )}
        </div>

        {/* Render children if expanded */}
        {isFolder && isExpanded && node.children && node.children.length > 0 && (
          <div className="relative border-l border-slate-800/70 ml-3.5">
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div id="file-tree-panel" className="h-full flex flex-col bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      {/* Header Bar */}
      <div className="shrink-0 p-3 bg-slate-900/90 border-b border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-200 tracking-wide">项目文件树</span>
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700/60 font-mono">
              {totalFiles} 文件
            </span>
          </div>

          {/* Controls: Expand all / Collapse all */}
          <div className="flex items-center gap-1">
            <button
              id="btn-tree-expand-all"
              type="button"
              onClick={expandAll}
              title="全部展开"
              className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition text-[11px] flex items-center"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
            </button>
            <button
              id="btn-tree-collapse-all"
              type="button"
              onClick={collapseAll}
              title="全部折叠"
              className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition text-[11px] flex items-center"
            >
              <ChevronsDownUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Search / Filter Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="tree-search-input"
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="搜索文件名或路径..."
            className="w-full bg-slate-950/80 border border-slate-700/70 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500/30 transition"
          />
          {searchFilter && (
            <button
              type="button"
              onClick={() => setSearchFilter('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Tree Content Area */}
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5 scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
        {filteredTree.length === 0 ? (
          <div className="py-12 px-4 text-center text-slate-500">
            <Filter className="w-6 h-6 mx-auto mb-2 text-slate-600" />
            <p className="text-xs">未找到匹配的文件或目录</p>
            {searchFilter && (
              <button
                type="button"
                onClick={() => setSearchFilter('')}
                className="mt-2 text-[11px] text-sky-400 hover:underline"
              >
                清除搜索条件
              </button>
            )}
          </div>
        ) : (
          filteredTree.map((node) => renderNode(node, 0))
        )}
      </div>

      {/* Tree Footer Summary */}
      <div className="shrink-0 px-3 py-2 bg-slate-950/70 border-t border-slate-800/80 text-[11px] text-slate-500 flex items-center justify-between">
        <span className="truncate">包含 {totalFolders} 个文件夹</span>
        {isLoadingFile && <span className="text-sky-400 font-mono text-[10px] animate-pulse">加载中...</span>}
      </div>
    </div>
  );
};
