export const DEFAULT_FUNCTION_ANALYSIS_MAX_DEPTH = 2;

export function parseFunctionAnalysisMaxDepth(value: string | undefined): number {
  if (!value?.trim()) return DEFAULT_FUNCTION_ANALYSIS_MAX_DEPTH;

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0
    ? parsed
    : DEFAULT_FUNCTION_ANALYSIS_MAX_DEPTH;
}
