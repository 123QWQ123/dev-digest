import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { IntentDeriveInput, PrIntent } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { createIntentService } from './compose.js';

/** An empty POST body reaches the validator as null → treat it as `{}`. */
const OptionalDeriveInput = z.preprocess((v) => v ?? {}, IntentDeriveInput);

/**
 * M3 — Intent layer.
 *   GET  /pulls/:id/intent  → the derived intent (null = never derived), with `stale`
 *   POST /pulls/:id/intent  → derive / re-derive (sync); `{force:true}` always re-derives
 */
export default async function intentRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = createIntentService(app.container, app.log);

  app.get(
    '/pulls/:id/intent',
    { schema: { params: IdParams, response: { 200: PrIntent.nullable() } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.get(workspaceId, req.params.id);
    },
  );

  // Tight per-route limit: each call can be an LLM request.
  app.post(
    '/pulls/:id/intent',
    {
      schema: { params: IdParams, body: OptionalDeriveInput, response: { 200: PrIntent } },
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.derive(workspaceId, req.params.id, req.body);
    },
  );
}
