// Tool errors: every one carries a non-empty next step that names a tool or an action.

export type ToolErrorCode =
  | 'invalid_repo'
  | 'invalid_pr'
  | 'repo_not_imported'
  | 'pr_not_found'
  | 'agent_not_found'
  | 'agent_ambiguous'
  | 'agent_disabled'
  | 'run_not_found'
  | 'no_finished_run'
  | 'run_failed'
  | 'run_cancelled'
  | 'run_vanished'
  | 'api_unreachable'
  | 'api_timeout'
  | 'api_forbidden_host'
  | 'api_not_found'
  | 'api_validation'
  | 'api_rate_limited'
  | 'api_server_error'
  | 'api_error'
  | 'bad_api_response'
  | 'route_not_allowed'
  | 'internal';

export const NEXT_STEP = {
  startApi: 'Start DevDigest with `./scripts/dev.sh --no-client`, then retry the same tool',
  hostUrl: 'Set DEVDIGEST_API_URL=http://127.0.0.1:3001 and restart the MCP server',
  listAgents: 'Call list_agents and pass one of its ids as `agent`',
  runAgain: 'Call run_agent_on_pr again',
  updateServer: 'Update mcp-server (`git pull`, then `cd mcp-server && npm install`) and retry',
} as const;

export class ToolError extends Error {
  constructor(
    public readonly code: ToolErrorCode,
    message: string,
    public readonly nextStep: string,
    /** True for transient failures the run poller may retry. */
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'ToolError';
    if (nextStep.trim().length === 0) throw new Error('ToolError requires a next step');
  }
}

export type ToolErrorResult = {
  isError: true;
  content: { type: 'text'; text: string }[];
};

/** Text shown to the model: "<what happened>. Next step: <what to do>." */
export function formatToolError(err: ToolError): string {
  const what = err.message.trim().replace(/[.\s]+$/, '');
  const next = err.nextStep.trim().replace(/[.\s]+$/, '');
  return `${what}. Next step: ${next}.`;
}

/** MCP tool result for an error. Intentionally has no structuredContent. */
export function toToolResult(err: ToolError): ToolErrorResult {
  return { isError: true, content: [{ type: 'text', text: formatToolError(err) }] };
}

/** Map a non-2xx API response (reduced to status + error code/message) to a ToolError. */
export function fromApiFailure(
  status: number,
  apiCode: string | null,
  apiMessage: string | null,
): ToolError {
  const detail = apiMessage ? ` (${apiMessage})` : '';
  if (status === 403 && apiCode === 'forbidden_host') {
    return new ToolError('api_forbidden_host', 'DevDigest API rejected the request host', NEXT_STEP.hostUrl);
  }
  if (status === 404) {
    return new ToolError(
      'api_not_found',
      `DevDigest API: resource not found${detail}`,
      'Check the repo and PR number (e.g. `gh pr view <pr> -R <repo>`) and that the repo is imported in the DevDigest studio',
    );
  }
  if (status === 422 || status === 400) {
    return new ToolError('api_validation', `DevDigest API rejected the request${detail}`, 'Check the tool arguments and retry');
  }
  if (status === 429) {
    return new ToolError(
      'api_rate_limited',
      'DevDigest API rate limit reached',
      'Wait ~1 minute, then call run_agent_on_pr again',
      true,
    );
  }
  if (status >= 500) {
    return new ToolError(
      'api_server_error',
      `DevDigest API failed with HTTP ${status}${detail}`,
      'Check the ./scripts/dev.sh terminal for the API error, then retry the same tool',
      true,
    );
  }
  return new ToolError(
    'api_error',
    `DevDigest API returned HTTP ${status}${detail}`,
    'Check the arguments and the DevDigest studio, then retry',
  );
}

export function apiUnreachable(): ToolError {
  return new ToolError('api_unreachable', 'DevDigest API is not reachable', NEXT_STEP.startApi, true);
}

export function apiTimeout(): ToolError {
  return new ToolError(
    'api_timeout',
    'DevDigest API did not answer in time',
    'Retry the same tool; if it keeps failing, check the ./scripts/dev.sh terminal',
    true,
  );
}

export function badApiResponse(): ToolError {
  return new ToolError(
    'bad_api_response',
    'DevDigest API returned an unexpected response shape',
    NEXT_STEP.updateServer,
  );
}

export function routeNotAllowed(): ToolError {
  return new ToolError(
    'route_not_allowed',
    'Request blocked: the route is not in the MCP allowlist',
    NEXT_STEP.updateServer,
  );
}
