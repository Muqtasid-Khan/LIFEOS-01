export type AssistantAvailabilityStatus =
  | 'checking'
  | 'configured'
  | 'not_configured'
  | 'server_unavailable';

export function resolveHealthAssistantStatus(
  resOk: boolean,
  payload: unknown
): AssistantAvailabilityStatus {
  if (!resOk || !payload || typeof payload !== 'object') {
    return 'server_unavailable';
  }
  const obj = payload as { ok?: unknown; assistantConfigured?: unknown };
  if (obj.ok !== true || typeof obj.assistantConfigured !== 'boolean') {
    return 'server_unavailable';
  }
  return obj.assistantConfigured ? 'configured' : 'not_configured';
}

export function classifyAssistantApiError(
  status: number | null,
  body: unknown
): 'not_configured' | 'rate_limited' | 'unauthorized' | 'server_unavailable' {
  if (status === 401) {
    return 'unauthorized';
  }
  if (status === 429) {
    return 'rate_limited';
  }
  const errCode =
    body && typeof body === 'object' && 'error' in body
      ? (body as { error?: unknown }).error
      : undefined;
  if (status === 503 && errCode === 'assistant_not_configured') {
    return 'not_configured';
  }
  return 'server_unavailable';
}
