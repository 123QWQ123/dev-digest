import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { LearnFindingResponse, MultiAgentRun, ReviewRunResponse, RunRequest } from '@devdigest/shared';
import type { RunEvent } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { NotFoundError } from '../../platform/errors.js';
import { parseLastEventId } from '../../platform/sse.js';
import { createReviewService } from './compose.js';

/**
 * reviews module.
 *   POST   /pulls/:id/review  {agentId} | {all:true}  → run review(s); returns runs
 *   POST   /pulls/:id/review  {agentIds:[…]}           → multi-agent run; returns runs + multi_run_id
 *   GET    /multi-agent-runs/latest[?pr_id=]           → newest multi-agent run (or null)
 *   GET    /multi-agent-runs/:id                       → one multi-agent run (columns, groups, totals)
 *   GET    /runs/:id/events                            → SSE stream of RunEvent (replay-first)
 *   GET    /runs/:id/trace                             → the single-document RunTrace
 *   GET    /pulls/:id/reviews                          → persisted reviews + findings for a PR
 *   POST   /findings/:id/(accept|dismiss)              → finding actions
 *   POST   /findings/:id/learn                         → draft memory record (201 new, 200 existing)
 */
const FINDING_ACTIONS = ['accept', 'dismiss'] as const;
/** RunRequest where a missing body (Fastify hands the validator null/undefined) means `{}`. */
const OptionalRunRequest = z.preprocess((v) => v ?? {}, RunRequest);
export default async function reviewsRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const { container } = app;
  const service = createReviewService(container, app.log);

  // ---- Run a review (manual trigger) -------------------------------
  // Tight per-route limit: each call can fan out to expensive LLM runs.
  // Both fields optional; an empty/missing body defaults to {} (validated at the edge).
  app.post(
    '/pulls/:id/review',
    {
      schema: { params: IdParams, body: OptionalRunRequest, response: { 200: ReviewRunResponse } },
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async (req): Promise<ReviewRunResponse> => {
    const { workspaceId } = await getContext(container, req);
    const body = req.body;
    if (body.agentIds !== undefined) {
      const targets = await service.resolveAgentSet(workspaceId, body.agentIds);
      const { runs, reviews, multi_run_id } = await service.runReview(
        workspaceId,
        req.params.id,
        targets,
        req.log,
        { multi: true },
      );
      return { pr_id: req.params.id, runs, reviews, ...(multi_run_id ? { multi_run_id } : {}) };
    }
    const targets = await service.resolveTargets(workspaceId, {
      ...(body.agentId !== undefined ? { agentId: body.agentId } : {}),
      ...(body.all !== undefined ? { all: body.all } : {}),
    });
    const { runs, reviews } = await service.runReview(
      workspaceId,
      req.params.id,
      targets,
      req.log,
    );
    return { pr_id: req.params.id, runs, reviews };
  });

  // ---- Multi-agent runs (static /latest is registered before /:id) --------
  app.get(
    '/multi-agent-runs/latest',
    {
      schema: {
        querystring: z.object({ pr_id: z.string().uuid().optional() }),
        response: { 200: MultiAgentRun.nullable() },
      },
    },
    async (req) => {
      const { workspaceId } = await getContext(container, req);
      return service.latestMultiRun(workspaceId, req.query.pr_id);
    },
  );

  app.get(
    '/multi-agent-runs/:id',
    { schema: { params: IdParams, response: { 200: MultiAgentRun } } },
    async (req) => {
      const { workspaceId } = await getContext(container, req);
      return service.getMultiRun(workspaceId, req.params.id);
    },
  );

  // ---- SSE: live run events (replay buffer first, then live; ends on done) -
  // No rate limit: SSE is one long-lived connection, not burst traffic.
  // A reconnecting EventSource sends `Last-Event-ID` (our ids are event seqs): only the missed events
  // are replayed. When the run is done the stream sends a final `end` frame, so the client closes
  // instead of reconnecting to a finished run.
  app.get(
    '/runs/:id/events',
    { schema: { params: IdParams }, config: { rateLimit: false } },
    async (req, reply) => {
    await getContext(container, req);
    const runId = req.params.id;
    const afterSeq = parseLastEventId(req.headers['last-event-id']);

    reply.sse(
      (async function* () {
        // Bridge the in-memory RunBus to an async iterator the SSE plugin drains.
        const queue: RunEvent[] = [];
        let resolve: (() => void) | null = null;
        let done = false;

        const unsubscribe = container.runBus.subscribe(
          runId,
          (e) => {
            queue.push(e);
            resolve?.();
          },
          afterSeq,
        );
        const offDone = container.runBus.onDone(runId, () => {
          done = true;
          resolve?.();
        });

        try {
          while (true) {
            if (queue.length === 0) {
              if (done) {
                yield { event: 'end', data: '{}' };
                break;
              }
              await new Promise<void>((r) => (resolve = r));
              resolve = null;
              continue;
            }
            const e = queue.shift()!;
            yield {
              id: String(e.seq),
              event: e.kind,
              data: JSON.stringify(e),
            };
          }
        } finally {
          unsubscribe();
          offDone();
        }
      })(),
    );
  });

  // ---- Active (in-flight) runs for a PR (server source of truth) ----------
  app.get('/pulls/:id/runs/active', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return service.activeRuns(workspaceId, req.params.id);
  });

  // ---- All runs for a PR (any status; the run history, incl. failures) -----
  app.get('/pulls/:id/runs', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return service.listRuns(workspaceId, req.params.id);
  });

  // ---- Delete one run from the history (+ its trace) ----------------------
  app.delete('/runs/:id', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    const ok = await service.deleteRun(workspaceId, req.params.id);
    return { ok };
  });

  // ---- Cancel an in-flight run --------------------------------------------
  app.post('/runs/:id/cancel', { schema: { params: IdParams } }, async (req) => {
    await getContext(container, req);
    await service.cancelRun(req.params.id);
    return { ok: true };
  });

  // ---- Run trace (single document; A5 enriches with multi-agent/stats) ----
  app.get('/runs/:id/trace', { schema: { params: IdParams } }, async (req) => {
    await getContext(container, req);
    const trace = await service.getRunTrace(req.params.id);
    if (!trace) throw new NotFoundError('Run trace not found');
    return trace;
  });

  // ---- Reads --------------------------------------------------------------
  app.get('/pulls/:id/reviews', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return service.reviewsForPull(workspaceId, req.params.id);
  });

  // ---- Delete a whole review run (one agent's pass) + its findings --------
  app.delete('/reviews/:id', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    const ok = await service.deleteReview(workspaceId, req.params.id);
    if (!ok) throw new NotFoundError('Review not found');
    return { ok: true };
  });

  // ---- Finding actions (accept / dismiss) ---------------------------------
  for (const action of FINDING_ACTIONS) {
    app.post(`/findings/:id/${action}`, { schema: { params: IdParams } }, async (req) => {
      const { workspaceId } = await getContext(container, req);
      const result = await service.actOnFinding(workspaceId, req.params.id, action);
      return result;
    });
  }

  // ---- Learn → memory (SPEC-08 AC-35 – AC-37) -----------------------------
  app.post(
    '/findings/:id/learn',
    { schema: { params: IdParams, response: { 200: LearnFindingResponse, 201: LearnFindingResponse } } },
    async (req, reply) => {
      const { workspaceId, userId } = await getContext(container, req);
      const { memory, created } = await service.learnFinding(workspaceId, userId, req.params.id);
      return reply.code(created ? 201 : 200).send({ memory });
    },
  );
}
