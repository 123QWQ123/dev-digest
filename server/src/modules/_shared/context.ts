import type { FastifyRequest } from 'fastify';
import type { Container } from '../../platform/container.js';

/** The container members this code actually uses (explicit deps, not a service locator). */
export type ContextDeps = Pick<Container, 'auth'>;

export interface RequestContext {
  workspaceId: string;
  userId: string;
}

/**
 * Resolve the tenancy context for a request via the AuthProvider. In MVP
 * (LocalNoAuthProvider) this always returns the default workspace + system user.
 * Every module uses this so workspace scoping is never forgotten.
 */
export async function getContext(
  container: ContextDeps,
  req: FastifyRequest,
): Promise<RequestContext> {
  const [user, workspace] = await Promise.all([
    container.auth.currentUser(req),
    container.auth.currentWorkspace(req),
  ]);
  // Demo (Blast Radius): no behaviour change — every route module depends on this helper.
  const ctx: RequestContext = { workspaceId: workspace.id, userId: user.id };
  return ctx;
}
