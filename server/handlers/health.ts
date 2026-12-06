export interface HealthStatus {
  ok: boolean;
  service: string;
  timestamp: string;
  assistantConfigured: boolean;
}

export function getHealthStatus(): HealthStatus {
  return {
    ok: true,
    service: 'lifeos-api',
    timestamp: new Date().toISOString(),
    assistantConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
  };
}
