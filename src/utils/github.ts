import { GitHubTreeItem, RepoInfo, TreeNode } from '../types';

export interface ParsedUrlResult {
  valid: boolean;
  owner?: string;
  repo?: string;
  error?: string;
}

/**
 * Validates and extracts owner & repo from GitHub URL or shorthand
 */
export function parseGitHubUrl(input: string): ParsedUrlResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, error: '请输入 GitHub 项目地址' };
  }

  // Handle various formats:
  // 1. https://github.com/owner/repo
  // 2. http://github.com/owner/repo
  // 3. github.com/owner/repo
  // 4. owner/repo
  let cleanInput = trimmed.replace(/\.git\/?$/, '');

  // Extract from full URL
  const urlPattern = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)(?:\/.*)?$/i;
  const urlMatch = cleanInput.match(urlPattern);

  if (urlMatch) {
    const owner = urlMatch[1];
    const repo = urlMatch[2];
    if (isValidName(owner) && isValidName(repo)) {
      return { valid: true, owner, repo };
    }
  }

  // Extract from owner/repo shorthand
  const shorthandPattern = /^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/;
  const shorthandMatch = cleanInput.match(shorthandPattern);

  if (shorthandMatch) {
    const owner = shorthandMatch[1];
    const repo = shorthandMatch[2];
    if (isValidName(owner) && isValidName(repo)) {
      return { valid: true, owner, repo };
    }
  }

  return {
    valid: false,
    error: '格式不正确，请输入有效的 GitHub 项目地址，如：https://github.com/facebook/react 或 facebook/react',
  };
}

function isValidName(name: string): boolean {
  return /^[a-zA-Z0-9_.-]+$/.test(name) && name.length > 0 && name !== '.' && name !== '..';
}

/**
 * Format authorization headers if a Personal Access Token is provided
 */
function getHeaders(token?: string): HeadersInit {
  const headers: HeadersInit = {
    Accept: 'application/vnd.github.v3+json',
  };
  if (token && token.trim()) {
    headers['Authorization'] = `token ${token.trim()}`;
  }
  return headers;
}

/**
 * Fetch GitHub repository information
 */
export async function fetchRepoInfo(owner: string, repo: string, token?: string): Promise<RepoInfo> {
  const url = `https://api.github.com/repos/${owner}/${repo}`;
  const response = await fetch(url, { headers: getHeaders(token) });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(`未找到仓库 "${owner}/${repo}"。请检查仓库名拼写是否正确，或该仓库是否为私有仓库。`);
    }
    if (response.status === 403) {
      const resetTime = response.headers.get('x-ratelimit-reset');
      const resetDate = resetTime ? new Date(parseInt(resetTime, 10) * 1000).toLocaleTimeString() : '';
      throw new Error(
        `GitHub API 请求次数超限 (403 Rate Limit)。可在左侧配置 GitHub Personal Access Token (PAT) 提升限制至 5000 次/小时${resetDate ? `，或等待 ${resetDate} 解除限制` : ''}。`
      );
    }
    throw new Error(`获取仓库信息失败 (${response.status} ${response.statusText})`);
  }

  const data = await response.json();
  return {
    owner: data.owner?.login || owner,
    name: data.name || repo,
    fullName: data.full_name || `${owner}/${repo}`,
    description: data.description || '该项目暂无描述',
    stars: data.stargazers_count || 0,
    forks: data.forks_count || 0,
    watchers: data.watchers_count || 0,
    openIssues: data.open_issues_count || 0,
    defaultBranch: data.default_branch || 'main',
    language: data.language,
    size: data.size || 0,
    htmlUrl: data.html_url || `https://github.com/${owner}/${repo}`,
    updatedAt: data.updated_at,
    license: data.license?.spdx_id || data.license?.name || null,
    avatarUrl: data.owner?.avatar_url,
    isPrivate: Boolean(data.private),
  };
}

/**
 * Fetch branches list
 */
export async function fetchBranches(owner: string, repo: string, token?: string): Promise<string[]> {
  try {
    const url = `https://api.github.com/repos/${owner}/${repo}/branches?per_page=10`;
    const response = await fetch(url, { headers: getHeaders(token) });
    if (!response.ok) return [];
    const data = await response.json();
    return data.map((b: { name: string }) => b.name);
  } catch {
    return [];
  }
}

/**
 * Fetch full repository tree recursively using Git Trees API
 */
export async function fetchRepoTree(
  owner: string,
  repo: string,
  branch: string,
  token?: string
): Promise<{ items: GitHubTreeItem[]; truncated: boolean }> {
  const url = `https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`;
  const response = await fetch(url, { headers: getHeaders(token) });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(`分支 "${branch}" 不存在或无访问权限。`);
    }
    if (response.status === 403) {
      throw new Error('GitHub API 调用次数已达上限，请在设置中填入 GitHub Personal Access Token。');
    }
    if (response.status === 409) {
      throw new Error('此仓库为空仓库（Git repository is empty）。');
    }
    throw new Error(`获取文件树失败 (${response.status})`);
  }

  const data = await response.json();
  return {
    items: data.tree || [],
    truncated: Boolean(data.truncated),
  };
}

/**
 * Convert flat GitHub Tree items into a nested tree structure
 */
export function buildFileTree(items: GitHubTreeItem[]): TreeNode[] {
  const rootNodes: TreeNode[] = [];
  const nodeMap = new Map<string, TreeNode>();

  // Filter out any git internal paths
  const cleanItems = items.filter((item) => !item.path.startsWith('.git/'));

  for (const item of cleanItems) {
    const parts = item.path.split('/');
    let currentPath = '';

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const prevPath = currentPath;
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const isLeaf = i === parts.length - 1;

      if (!nodeMap.has(currentPath)) {
        const node: TreeNode = {
          id: currentPath,
          path: currentPath,
          name: part,
          type: isLeaf ? item.type : 'tree',
          size: isLeaf ? item.size : undefined,
          sha: isLeaf ? item.sha : undefined,
          level: i,
          children: isLeaf && item.type === 'blob' ? undefined : [],
        };

        nodeMap.set(currentPath, node);

        if (i === 0) {
          rootNodes.push(node);
        } else {
          const parent = nodeMap.get(prevPath);
          if (parent && parent.children) {
            parent.children.push(node);
          }
        }
      }
    }
  }

  // Recursive sort: directories first, then alphabetical
  function sortTree(nodes: TreeNode[]) {
    nodes.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'tree' ? -1 : 1;
      }
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });

    for (const node of nodes) {
      if (node.children && node.children.length > 0) {
        sortTree(node.children);
      }
    }
  }

  sortTree(rootNodes);
  return rootNodes;
}

/**
 * Detect image extensions
 */
export function isImageFile(path: string): boolean {
  const ext = path.toLowerCase().split('.').pop() || '';
  return ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico', 'bmp', 'avif'].includes(ext);
}

/**
 * Detect binary extensions that cannot be parsed as text
 */
export function isBinaryFile(path: string): boolean {
  const ext = path.toLowerCase().split('.').pop() || '';
  return [
    'pdf',
    'zip',
    'tar',
    'gz',
    '7z',
    'rar',
    'wasm',
    'exe',
    'dll',
    'so',
    'dylib',
    'bin',
    'woff',
    'woff2',
    'ttf',
    'eot',
    'otf',
    'mp3',
    'mp4',
    'mov',
    'avi',
    'webm',
    'sqlite',
    'db',
  ].includes(ext);
}

/**
 * Fetch file content directly.
 * Tries raw.githubusercontent.com first (fast, bypasses rate limit for public repos),
 * then falls back to GitHub Contents API.
 */
export async function fetchFileContent(
  owner: string,
  repo: string,
  branch: string,
  path: string,
  token?: string
): Promise<{ content: string; isBinary?: boolean; isImage?: boolean; imageUrl?: string }> {
  // Check if it's an image
  if (isImageFile(path)) {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
    return {
      content: '',
      isImage: true,
      imageUrl: rawUrl,
    };
  }

  // Check if it's a binary file
  if (isBinaryFile(path)) {
    return {
      content: '二进制文件无法直接以文本格式预览。',
      isBinary: true,
    };
  }

  // Try raw URL first
  try {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
    const rawResponse = await fetch(rawUrl);
    if (rawResponse.ok) {
      const text = await rawResponse.text();
      return { content: text };
    }
  } catch {
    // If raw fails, fall through to GitHub API
  }

  // Fallback to GitHub API
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${branch}`;
  const response = await fetch(apiUrl, { headers: getHeaders(token) });

  if (!response.ok) {
    if (response.status === 403) {
      throw new Error('API 调用次数超限，请提供 GitHub Token 后重试。');
    }
    throw new Error(`获取文件内容失败 (${response.status})`);
  }

  const data = await response.json();

  if (data.encoding === 'base64' && data.content) {
    try {
      // Decode base64 UTF-8 properly
      const binaryString = atob(data.content.replace(/\s/g, ''));
      const bytes = Uint8Array.from(binaryString, (c) => c.charCodeAt(0));
      const decoded = new TextDecoder('utf-8').decode(bytes);
      return { content: decoded };
    } catch {
      return { content: atob(data.content.replace(/\s/g, '')) };
    }
  }

  if (typeof data.content === 'string') {
    return { content: data.content };
  }

  return { content: '无法显示该文件内容。' };
}

/**
 * Map file extension to highlight.js language and friendly label
 */
export function getLanguageInfo(filePath: string): { lang: string; label: string } {
  const fileName = filePath.toLowerCase().split('/').pop() || '';
  const ext = fileName.split('.').pop() || '';

  // Special full filenames
  if (fileName === 'dockerfile') return { lang: 'dockerfile', label: 'Dockerfile' };
  if (fileName === 'makefile') return { lang: 'makefile', label: 'Makefile' };
  if (fileName === 'package.json') return { lang: 'json', label: 'JSON' };
  if (fileName.startsWith('.env')) return { lang: 'bash', label: 'Shell' };
  if (fileName === 'cargo.toml') return { lang: 'toml', label: 'TOML' };

  switch (ext) {
    case 'ts':
      return { lang: 'typescript', label: 'TypeScript' };
    case 'tsx':
      return { lang: 'typescript', label: 'TypeScript (React)' };
    case 'js':
    case 'mjs':
    case 'cjs':
      return { lang: 'javascript', label: 'JavaScript' };
    case 'jsx':
      return { lang: 'javascript', label: 'JavaScript (React)' };
    case 'py':
      return { lang: 'python', label: 'Python' };
    case 'rs':
      return { lang: 'rust', label: 'Rust' };
    case 'go':
      return { lang: 'go', label: 'Go' };
    case 'java':
      return { lang: 'java', label: 'Java' };
    case 'c':
      return { lang: 'c', label: 'C' };
    case 'cpp':
    case 'cc':
    case 'h':
    case 'hpp':
      return { lang: 'cpp', label: 'C++' };
    case 'cs':
      return { lang: 'csharp', label: 'C#' };
    case 'php':
      return { lang: 'php', label: 'PHP' };
    case 'rb':
      return { lang: 'ruby', label: 'Ruby' };
    case 'swift':
      return { lang: 'swift', label: 'Swift' };
    case 'kt':
    case 'kts':
      return { lang: 'kotlin', label: 'Kotlin' };
    case 'html':
    case 'htm':
      return { lang: 'xml', label: 'HTML' };
    case 'css':
      return { lang: 'css', label: 'CSS' };
    case 'scss':
    case 'sass':
      return { lang: 'scss', label: 'SCSS' };
    case 'less':
      return { lang: 'less', label: 'LESS' };
    case 'json':
      return { lang: 'json', label: 'JSON' };
    case 'md':
    case 'markdown':
      return { lang: 'markdown', label: 'Markdown' };
    case 'yml':
    case 'yaml':
      return { lang: 'yaml', label: 'YAML' };
    case 'toml':
      return { lang: 'toml', label: 'TOML' };
    case 'xml':
    case 'svg':
      return { lang: 'xml', label: 'XML' };
    case 'sql':
      return { lang: 'sql', label: 'SQL' };
    case 'sh':
    case 'bash':
    case 'zsh':
      return { lang: 'bash', label: 'Bash' };
    case 'vue':
      return { lang: 'xml', label: 'Vue' };
    case 'svelte':
      return { lang: 'xml', label: 'Svelte' };
    case 'graphql':
    case 'gql':
      return { lang: 'graphql', label: 'GraphQL' };
    default:
      return { lang: 'plaintext', label: ext.toUpperCase() || 'Text' };
  }
}

/**
 * Format bytes to readable size
 */
export function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null) return '';
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/**
 * Format number with comma separators
 */
export function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'k';
  }
  return num.toLocaleString();
}
