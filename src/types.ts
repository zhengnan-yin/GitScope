export interface RepoInfo {
  owner: string;
  name: string;
  fullName: string;
  description: string;
  stars: number;
  forks: number;
  watchers: number;
  openIssues: number;
  defaultBranch: string;
  language: string | null;
  size: number; // in KB
  htmlUrl: string;
  updatedAt: string;
  license?: string | null;
  avatarUrl?: string;
  isPrivate?: boolean;
}

export interface GitHubTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree';
  sha: string;
  size?: number;
  url: string;
}

export interface TreeNode {
  id: string;
  path: string;
  name: string;
  type: 'blob' | 'tree';
  size?: number;
  sha?: string;
  children?: TreeNode[];
  level: number;
}

export interface FileContentState {
  path: string;
  content: string;
  size?: number;
  sha?: string;
  language?: string;
  isBinary?: boolean;
  isImage?: boolean;
  imageUrl?: string;
  loading: boolean;
  error: string | null;
}

export interface RepoAnalysisData {
  repoInfo: RepoInfo;
  tree: TreeNode[];
  rawTreeCount: number;
  branches: string[];
  currentBranch: string;
  languagesBreakdown?: Record<string, number>;
}

export interface TechStackItem {
  name: string;
  category: string;
  description?: string;
}

export interface EntryFileItem {
  path: string;
  reason: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface ProjectAIAnalysis {
  primaryLanguage: string;
  secondaryLanguages: string[];
  techStack: TechStackItem[];
  entryFiles: EntryFileItem[];
  projectType: string;
  architectureSummary: string;
}

export type WorkLogType =
  | 'github_check'
  | 'file_count'
  | 'filter'
  | 'ai_analysis'
  | 'entry_verification'
  | 'subfunction_analysis'
  | 'module_analysis';

export interface WorkLogItem {
  id: string;
  time: string;
  type: WorkLogType;
  title: string;
  status: 'pending' | 'success' | 'warning' | 'error';
  summary: string;
  details?: Record<string, any>;
}

export interface VerifiedEntryResult {
  filePath: string;
  isEntry: boolean;
  confidence: 'high' | 'medium' | 'low';
  entryType: string;
  reason: string;
  keySymbols?: string[];
  totalLines?: number;
  isTruncated?: boolean;
}

export interface EntryVerificationPayload {
  candidatePath: string;
  result: VerifiedEntryResult;
  aiRequest: any;
  aiResponse: any;
  timestamp: string;
}

export interface SubFunctionItem {
  id: string;
  name: string;
  filePath: string;
  callerFilePath?: string;
  description: string;
  drillDownRecommendation: -1 | 0 | 1; // -1: 不需要进一步下钻分析, 0: 不确定, 1: 需要进一步下钻分析
  drillDownReason?: string;
  invocationLocation?: string;
  depth?: number;
  status?: SubFunctionStatus;
  definitionLocation?: FunctionDefinitionLocation;
  stopReason?: string;
  children?: SubFunctionItem[];
  moduleId?: string;
}

export type SubFunctionStatus =
  | 'idle'
  | 'locating'
  | 'analyzing'
  | 'analyzed'
  | 'skipped'
  | 'error';

export interface FunctionDefinitionLocation {
  filePath: string;
  startLine: number;
  endLine: number;
  stage: 'same-file' | 'ai-candidate' | 'project-search';
  extraction: 'exact' | 'fallback';
}

export interface FunctionCallGraph {
  parentFunction: {
    name: string;
    filePath: string;
    description: string;
    moduleId?: string;
  };
  subFunctions: SubFunctionItem[];
  summary?: string;
}

export interface FunctionModule {
  id: string;
  name: string;
  description: string;
  color: string;
  nodeIds: string[];
}

export interface FunctionModuleAnalysis {
  modules: FunctionModule[];
  aiRequest: any;
  aiResponse: any;
  timestamp: string;
}

export interface SubFunctionAnalysisPayload {
  id: string;
  parentFunction: string;
  filePath: string;
  result: FunctionCallGraph;
  aiRequest: any;
  aiResponse: any;
  timestamp: string;
  functionIdentity: string;
  cacheStatus: 'hit' | 'miss';
  cacheKey?: string;
}

export interface FunctionAnalysisCacheEntry {
  key: string;
  branch: string;
  filePath: string;
  functionName: string;
  codeHash: string;
  result: FunctionCallGraph;
  aiRequest: any;
  aiResponse: any;
  createdAt: string;
}

export interface AIInvocationPayloads {
  request: any;
  response: any;
  timestamp: string;
}

export interface AIAnalysisResponse {
  data: ProjectAIAnalysis;
  aiRequest: any;
  aiResponse: any;
}

export interface AnalysisSnapshot {
  id: string;
  savedAt: string;
  currentUrl: string;
  repoInfo: RepoInfo;
  tree: TreeNode[];
  rawItems: GitHubTreeItem[];
  codeFiles: string[];
  branches: string[];
  currentBranch: string;
  aiAnalysis: ProjectAIAnalysis | null;
  aiRequest: any;
  aiResponse: any;
  verifiedEntry: VerifiedEntryResult | null;
  entryVerificationPayloads: EntryVerificationPayload[];
  evaluatedEntries: Record<string, VerifiedEntryResult>;
  functionGraph: FunctionCallGraph | null;
  subFunctionPayloads: SubFunctionAnalysisPayload[];
  functionAnalysisCache: Record<string, FunctionAnalysisCacheEntry>;
  moduleAnalysis: FunctionModuleAnalysis | null;
  workLogs: WorkLogItem[];
  selectedFile: FileContentState | null;
  markdown: string;
}
