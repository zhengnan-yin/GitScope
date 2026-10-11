import {
  extractFunctionSnippet,
  type FunctionSnippet,
} from './functionLocator';

export type LocationStage = 'same-file' | 'ai-candidate' | 'project-search';

export interface LocatedFunction extends FunctionSnippet {
  stage: LocationStage;
}

export interface FunctionLocationInput {
  functionName: string;
  parentFilePath: string;
  parentFileContent: string;
  projectFiles: string[];
  getFileContent(path: string): Promise<string>;
  getAiCandidates(): Promise<string[]>;
  searchConcurrency?: number;
}

function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
}

const NON_PROJECT_DIRECTORY_SEGMENTS = new Set([
  '.cargo',
  '.venv',
  'build',
  'dist',
  'external',
  'generated',
  'node_modules',
  'out',
  'pods',
  'site-packages',
  'target',
  'third-party',
  'third_party',
  'vendor',
  'vendors',
  'venv',
]);

export function isDependencyPath(filePath: string): boolean {
  return normalizePath(filePath)
    .split('/')
    .slice(0, -1)
    .some((segment) => NON_PROJECT_DIRECTORY_SEGMENTS.has(segment));
}

function getExtension(filePath: string): string {
  return filePath.split('.').pop()?.toLowerCase() || '';
}

function nameTokens(functionName: string): string[] {
  return functionName
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^a-zA-Z0-9]+/)
    .map((token) => token.toLowerCase())
    .filter(Boolean);
}

export function rankProjectFiles(
  files: string[],
  functionName: string,
  parentFilePath: string
): string[] {
  const parentExtension = getExtension(parentFilePath);
  const tokens = nameTokens(functionName);

  return files
    .filter((filePath) => !isDependencyPath(filePath))
    .map((filePath, index) => {
      const normalized = normalizePath(filePath);
      const sameExtension = getExtension(filePath) === parentExtension;
      const nameRelated = tokens.length > 0 && tokens.every((token) => normalized.includes(token));
      const score = (sameExtension ? 2 : 0) + (nameRelated ? 1 : 0);
      return { filePath, index, score };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ filePath }) => filePath);
}

function withStage(snippet: FunctionSnippet, stage: LocationStage): LocatedFunction {
  return { ...snippet, stage };
}

export async function locateFunctionDefinition(
  input: FunctionLocationInput
): Promise<LocatedFunction | null> {
  const {
    functionName,
    parentFilePath,
    parentFileContent,
    projectFiles,
    getFileContent,
    getAiCandidates,
  } = input;
  const concurrency = Math.max(1, Math.floor(input.searchConcurrency || 4));
  const projectPathMap = new Map(
    projectFiles
      .filter((filePath) => !isDependencyPath(filePath))
      .map((filePath) => [normalizePath(filePath), filePath])
  );
  const checked = new Set<string>();

  const parentPathKey = normalizePath(parentFilePath);
  checked.add(parentPathKey);
  const sameFile = isDependencyPath(parentFilePath)
    ? null
    : extractFunctionSnippet(parentFileContent, parentFilePath, functionName);
  if (sameFile) return withStage(sameFile, 'same-file');

  let aiCandidates: string[] = [];
  try {
    aiCandidates = await getAiCandidates();
  } catch {
    aiCandidates = [];
  }

  for (const candidate of aiCandidates) {
    const candidateKey = normalizePath(candidate);
    const verifiedPath = projectPathMap.get(candidateKey);
    if (!verifiedPath || checked.has(candidateKey)) continue;
    checked.add(candidateKey);

    try {
      const content = await getFileContent(verifiedPath);
      const snippet = extractFunctionSnippet(content, verifiedPath, functionName);
      if (snippet) return withStage(snippet, 'ai-candidate');
    } catch {
      // A missing candidate should not prevent project-wide fallback.
    }
  }

  const remaining = rankProjectFiles(projectFiles, functionName, parentFilePath)
    .filter((filePath) => !checked.has(normalizePath(filePath)));

  for (let index = 0; index < remaining.length; index += concurrency) {
    const batch = remaining.slice(index, index + concurrency);
    const results = await Promise.allSettled(
      batch.map(async (filePath) => ({
        filePath,
        content: await getFileContent(filePath),
      }))
    );

    for (let resultIndex = 0; resultIndex < results.length; resultIndex += 1) {
      const result = results[resultIndex];
      if (result.status !== 'fulfilled') continue;
      const snippet = extractFunctionSnippet(
        result.value.content,
        result.value.filePath,
        functionName
      );
      if (snippet) return withStage(snippet, 'project-search');
    }
  }

  return null;
}
