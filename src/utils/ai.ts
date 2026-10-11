import {
  GitHubTreeItem,
  ProjectAIAnalysis,
  AIAnalysisResponse,
  VerifiedEntryResult,
  FunctionCallGraph,
} from '../types';

/**
 * Common non-code extensions to filter out:
 * Images, Audio, Video, Binaries, Fonts, Documents, Lock files, and generic meta assets.
 */
export const NON_CODE_EXTENSIONS = new Set([
  // Images
  'png', 'jpg', 'jpeg', 'gif', 'svg', 'ico', 'webp', 'bmp', 'tiff', 'tif', 'psd', 'ai', 'eps', 'raw', 'cr2',
  // Audio & Video
  'mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma', 'mp4', 'mov', 'avi', 'mkv', 'webm', 'flv', 'wmv', 'm4v',
  // Binaries, Executables & Archives
  'zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar', 'exe', 'dll', 'so', 'dylib', 'bin', 'iso', 'dmg',
  'class', 'jar', 'war', 'ear', 'wasm', 'pyc', 'pyo', 'pyd', 'o', 'obj', 'a', 'lib', 'apk', 'ipa',
  // Fonts
  'woff', 'woff2', 'ttf', 'otf', 'eot',
  // Documents, Spreadsheets & Presentations
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'rtf', 'odt', 'ods', 'odp', 'csv', 'tsv',
  // Lock files, Logs, Maps & Cache
  'lock', 'log', 'map', 'cache', 'sublime-workspace', 'suo', 'user', 'tmp', 'bak', 'swp',
  // Documentation / Non-code text files (markdown, text notes, licenses)
  'md', 'markdown', 'txt', 'rst', 'pdf', 'license'
]);

/**
 * Recognized lock/meta filenames that might not have standard extensions
 */
export const NON_CODE_FILENAMES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lock',
  'bun.lockb',
  'cargo.lock',
  'composer.lock',
  'gemfile.lock',
  'poetry.lock',
  'pipfile.lock',
  'license',
  'license.txt',
  'licence',
  'notice',
  'copying',
  '.ds_store',
  'thumbs.db',
  '.gitignore',
  '.gitattributes',
  '.gitmodules',
]);

/**
 * Checks if a file path is considered a source code or config file
 */
export function isCodeFile(filePath: string): boolean {
  const fileName = filePath.toLowerCase().split('/').pop() || '';
  if (!fileName) return false;

  // Check explicit non-code filenames
  if (NON_CODE_FILENAMES.has(fileName)) {
    return false;
  }

  // Check extensions
  const parts = fileName.split('.');
  if (parts.length > 1) {
    const ext = parts.pop() || '';
    if (NON_CODE_EXTENSIONS.has(ext)) {
      return false;
    }
  }

  return true;
}

/**
 * Filter a list of tree items to keep only code files
 */
export function filterCodeFiles(items: GitHubTreeItem[]): string[] {
  return items
    .filter((item) => item.type === 'blob' && isCodeFile(item.path))
    .map((item) => item.path);
}

/**
 * Recursively inspects an object or array.
 * If any string field length > 500, truncates to the first 500 chars,
 * and appends "··· (后续还有 X 字节)" calculating remaining UTF-8 bytes.
 */
export function truncateJsonFields(data: any, maxChars: number = 500): any {
  if (typeof data === 'string') {
    if (data.length > maxChars) {
      const truncated = data.slice(0, maxChars);
      const remaining = data.slice(maxChars);
      const remainingBytes = new TextEncoder().encode(remaining).length;
      return `${truncated}··· (后续还有 ${remainingBytes.toLocaleString()} 字节)`;
    }
    return data;
  }
  if (Array.isArray(data)) {
    return data.map((item) => truncateJsonFields(item, maxChars));
  }
  if (data !== null && typeof data === 'object') {
    const result: Record<string, any> = {};
    for (const key of Object.keys(data)) {
      result[key] = truncateJsonFields(data[key], maxChars);
    }
    return result;
  }
  return data;
}

/**
 * Calls backend /api/analyze-repo to perform Gemini AI structured analysis
 */
export async function requestAIAnalysis(
  repoName: string,
  defaultBranch: string,
  codeFiles: string[]
): Promise<AIAnalysisResponse> {
  const response = await fetch('/api/analyze-repo', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      repoName,
      defaultBranch,
      codeFiles,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `AI 分析接口请求失败 (${response.status})`);
  }

  const result = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'AI 返回数据格式不符合预期');
  }

  return {
    data: result.data as ProjectAIAnalysis,
    aiRequest: result.aiRequest || null,
    aiResponse: result.aiResponse || null,
  };
}

/**
 * Processes file content for AI Entry Analysis:
 * If <= 4000 lines, returns entire content.
 * If > 4000 lines, takes first 2000 lines and last 2000 lines.
 */
export function processContentForEntryAnalysis(content: string): {
  processedContent: string;
  totalLines: number;
  isTruncated: boolean;
  truncatedLineCount: number;
} {
  const lines = content.split('\n');
  const totalLines = lines.length;

  if (totalLines <= 4000) {
    return {
      processedContent: content,
      totalLines,
      isTruncated: false,
      truncatedLineCount: 0,
    };
  }

  const headLines = lines.slice(0, 2000);
  const tailLines = lines.slice(-2000);
  const skippedCount = totalLines - 4000;

  const processedContent = [
    ...headLines,
    `\n// ... [代码超过4000行，按规则已省略截断中间 ${skippedCount.toLocaleString()} 行] ...\n`,
    ...tailLines,
  ].join('\n');

  return {
    processedContent,
    totalLines,
    isTruncated: true,
    truncatedLineCount: skippedCount,
  };
}

export interface EntryVerificationResponse {
  data: VerifiedEntryResult;
  aiRequest: any;
  aiResponse: any;
}

/**
 * Calls backend /api/verify-entry-file to verify if candidate file is a real entry file
 */
export async function requestEntryFileVerification(params: {
  repoUrl: string;
  description: string;
  primaryLanguage: string;
  filePath: string;
  fileContent: string;
  totalLines: number;
  isTruncated: boolean;
}): Promise<EntryVerificationResponse> {
  const response = await fetch('/api/verify-entry-file', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `AI 入口研判接口请求失败 (${response.status})`);
  }

  const result = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'AI 返回入口研判数据格式不符合预期');
  }

  return {
    data: result.data as VerifiedEntryResult,
    aiRequest: result.aiRequest || null,
    aiResponse: result.aiResponse || null,
  };
}

export interface SubFunctionAnalysisResponse {
  data: FunctionCallGraph;
  aiRequest: any;
  aiResponse: any;
}

export interface FunctionModuleAnalysisResponse {
  data: { modules: Array<{ id: string; name: string; description: string; color: string; nodeIds: string[] }> };
  aiRequest: any;
  aiResponse: any;
}

export async function requestFunctionModuleAnalysis(params: {
  repoUrl: string;
  description: string;
  primaryLanguage: string;
  techStack: unknown;
  nodes: Array<{ id: string; name: string; description: string; filePath: string }>;
}): Promise<FunctionModuleAnalysisResponse> {
  const response = await fetch('/api/analyze-function-modules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success || !result.data) {
    throw new Error(result.error || `AI 鍑芥暟妯″潡鍒嗘瀽璇锋眰澶辫触 (${response.status})`);
  }
  return {
    data: result.data,
    aiRequest: result.aiRequest || null,
    aiResponse: result.aiResponse || null,
  };
}

/**
 * Calls backend /api/analyze-sub-functions to identify key sub-functions invoked by target function
 */
export async function requestSubFunctionAnalysis(params: {
  repoUrl: string;
  description: string;
  primaryLanguage: string;
  parentFunction: { name: string; filePath: string; description?: string } | string;
  filePath: string;
  fileContent: string;
  projectFiles?: string[];
}): Promise<SubFunctionAnalysisResponse> {
  const response = await fetch('/api/analyze-sub-functions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `AI 关键子函数识别接口请求失败 (${response.status})`);
  }

  const result = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'AI 返回子函数识别数据格式不符合预期');
  }

  return {
    data: result.data as FunctionCallGraph,
    aiRequest: result.aiRequest || null,
    aiResponse: result.aiResponse || null,
  };
}

function normalizeProjectPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
}

export function normalizeCandidatePaths(
  candidates: unknown,
  projectFiles: string[],
  limit = 12
): string[] {
  if (!Array.isArray(candidates) || limit <= 0) return [];

  const projectPaths = new Map(
    projectFiles.map((filePath) => [normalizeProjectPath(filePath), filePath])
  );
  const seen = new Set<string>();
  const result: string[] = [];

  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const key = normalizeProjectPath(candidate);
    const projectPath = projectPaths.get(key);
    if (!projectPath || seen.has(key)) continue;
    seen.add(key);
    result.push(projectPath);
    if (result.length >= limit) break;
  }

  return result;
}

export async function requestAnalysisConfig(): Promise<{
  functionAnalysisMaxDepth: number;
}> {
  const response = await fetch('/api/analysis-config');
  if (!response.ok) {
    throw new Error(`获取递归分析配置失败 (${response.status})`);
  }
  const result = await response.json();
  return {
    functionAnalysisMaxDepth:
      Number.isInteger(result.functionAnalysisMaxDepth) && result.functionAnalysisMaxDepth >= 0
        ? result.functionAnalysisMaxDepth
        : 2,
  };
}

export async function requestFunctionFileCandidates(params: {
  functionName: string;
  parentFilePath: string;
  primaryLanguage: string;
  projectFiles: string[];
}): Promise<{ candidates: string[]; aiRequest: unknown; aiResponse: unknown }> {
  const response = await fetch('/api/locate-function-candidates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `AI 函数文件定位接口请求失败 (${response.status})`);
  }

  const result = await response.json();
  if (!result.success) throw new Error(result.error || 'AI 函数文件定位失败');
  return {
    candidates: normalizeCandidatePaths(result.candidates, params.projectFiles),
    aiRequest: result.aiRequest || null,
    aiResponse: result.aiResponse || null,
  };
}
