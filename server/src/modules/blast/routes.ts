import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { BlastRadiusReport, PrHistoryReport } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { createBlastHistoryService, createBlastService } from './compose.js';

/**
 * M4 — Blast Radius; never calls a model and never re-parses code.
 *   GET /pulls/:id/blast → changed symbols → direct callers → endpoints/crons, from the repo-intel index
 *   GET /pulls/:id/history → prior merged PRs touching the same files (one GitHub GraphQL request, cached)
 */
export default async function blastRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = createBlastService(app.container, app.log);
  const history = createBlastHistoryService(app.container, app.log);

  app.get(
    '/pulls/:id/blast',
    { schema: { params: IdParams, response: { 200: BlastRadiusReport } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.get(workspaceId, req.params.id);
    },
  );

  app.get(
    '/pulls/:id/history',
    {
      schema: { params: IdParams, response: { 200: PrHistoryReport } },
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return history.get(workspaceId, req.params.id);
    },
  );
}
