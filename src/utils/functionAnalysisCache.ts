export interface FunctionAnalysisCacheKeyInput {
  branch: string;
  filePath: string;
  functionName: string;
  code: string;
}

function normalizeIdentityPart(value: string): string {
  return value.trim().replace(/\\/g, '/').toLowerCase();
}

export function hashFunctionSource(code: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < code.length; index += 1) {
    hash ^= code.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function createFunctionAnalysisCacheKey(input: FunctionAnalysisCacheKeyInput): string {
  return [
    normalizeIdentityPart(input.branch),
    normalizeIdentityPart(input.filePath),
    normalizeIdentityPart(input.functionName),
    hashFunctionSource(input.code),
  ].join('::');
}
