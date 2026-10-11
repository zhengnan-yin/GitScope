import type { SubFunctionAnalysisPayload } from '../types';

export function findSubFunctionPayloadForLog(
  log: Pick<{ id: string; title: string; summary: string }, 'id' | 'title' | 'summary'>,
  payloads: SubFunctionAnalysisPayload[]
): SubFunctionAnalysisPayload | undefined {
  return payloads.find((payload) => payload.id === log.id)
    || payloads.find((payload) => !payload.id && (
      log.title.includes(payload.parentFunction) || log.summary.includes(payload.parentFunction)
    ));
}
