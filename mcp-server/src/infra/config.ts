export const DEFAULT_API_URL = 'http://127.0.0.1:3001';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

export interface McpConfig {
  /** Origin of the DevDigest API, no trailing slash. Always loopback http. */
  apiUrl: string;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

/**
 * The DevDigest API has no auth by design: only a loopback http origin is accepted,
 * so a bad env value can never point this process (and its LLM-triggering POST) elsewhere.
 */
export function parseApiUrl(raw: string | undefined): string {
  const value = raw === undefined || raw.trim() === '' ? DEFAULT_API_URL : raw.trim();
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigError('DEVDIGEST_API_URL is not a valid URL. Use http://127.0.0.1:3001');
  }
  if (url.protocol !== 'http:') {
    throw new ConfigError('DEVDIGEST_API_URL must use http: (loopback only). Use http://127.0.0.1:3001');
  }
  if (!LOOPBACK_HOSTS.has(url.hostname.toLowerCase())) {
    throw new ConfigError(
      'DEVDIGEST_API_URL must point to a loopback host (127.0.0.1, localhost or ::1): the API has no auth',
    );
  }
  if (url.username !== '' || url.password !== '' || (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) {
    throw new ConfigError('DEVDIGEST_API_URL must be a bare origin like http://127.0.0.1:3001');
  }
  return url.origin;
}

export function loadConfig(env: Record<string, string | undefined>): McpConfig {
  return { apiUrl: parseApiUrl(env['DEVDIGEST_API_URL']) };
}
