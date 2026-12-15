import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  EvalAgentDashboard,
  EvalCaseCheckStart,
  EvalCaseCreate,
  EvalCaseFromFinding,
  EvalCasePatch,
  EvalRunStart,
  EvalCaseRecord,
  EvalCasePreview,
  EvalCompare,
  EvalOverview,
  EvalPromoteResponse,
  EvalRunAllResponse,
  EvalRunDetail,
  EvalRunSummary,
  EvalSkillDashboard,
  EvalSkillRunStart,
} from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { createEvalsService } from './compose.js';
import {
  caseCheckInputError,
  caseCreateInputError,
  casePatchInputError,
  ownerChoiceInputError,
  runStartInputError,
  skillRunStartInputError,
  validationIssues,
} from './helpers.js';

const CompareQuery = z.object({ a: z.string().uuid(), b: z.string().uuid() });
/** An empty body arrives as `null` (insights 2026-11-27), so `.default()`s still apply. */
const orEmpty = <T extends z.ZodTypeAny>(schema: T) => z.preprocess((v) => v ?? {}, schema);
const CasePatchBody = orEmpty(EvalCasePatch);
const RunStartBody = orEmpty(EvalRunStart);
const CaseCheckBody = orEmpty(EvalCaseCheckStart);
const SkillRunStartBody = orEmpty(EvalSkillRunStart);
const CaseFromFindingBody = orEmpty(EvalCaseFromFinding);

/**
 * Eval pipeline (SPEC-06, SPEC-07): regression cases per agent or skill, background runs, dashboards, Compare/Promote.
 * Case/run write bodies are validated by their route schema with `attachValidation`, so a failure
 * becomes a 400 with per-field errors (spec AC-9 / AC-11) instead of the generic 422.
 */
export default async function evalsRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = createEvalsService(app.container, app.log);

  // Runs left `running` by a dead process can never finish (single instance per DB, like the other reapers).
  try {
    const failed = await service.failOrphanedRuns();
    if (failed > 0) app.log.info({ failed }, 'failed orphaned eval runs on boot');
  } catch (err) {
    app.log.warn({ err: (err as Error).message }, 'orphaned eval-run sweep failed (non-fatal)');
  }
  try {
    const failed = await service.failOrphanedChecks();
    if (failed > 0) app.log.info({ failed }, 'failed orphaned eval case checks on boot');
  } catch (err) {
    app.log.warn({ err: (err as Error).message }, 'orphaned eval-case-check sweep failed (non-fatal)');
  }

  // ---- cases from findings ----
  app.get(
    '/findings/:id/eval-case/preview',
    { schema: { params: IdParams, response: { 200: EvalCasePreview } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.preview(workspaceId, req.params.id);
    },
  );

  app.post(
    '/findings/:id/eval-case',
    {
      attachValidation: true,
      schema: { params: IdParams, body: CaseFromFindingBody, response: { 200: EvalCaseRecord, 201: EvalCaseRecord } },
    },
    async (req, reply) => {
      if (req.validationError) throw ownerChoiceInputError();
      const { workspaceId } = await getContext(app.container, req);
      const { record, created } = await service.createFromFinding(workspaceId, req.params.id, req.body);
      return reply.code(created ? 201 : 200).send(record);
    },
  );

  // ---- case CRUD ----
  app.get(
    '/agents/:id/eval-cases',
    { schema: { params: IdParams, response: { 200: z.array(EvalCaseRecord) } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.listCases(workspaceId, req.params.id);
    },
  );

  app.post(
    '/agents/:id/eval-cases',
    { attachValidation: true, schema: { params: IdParams, body: EvalCaseCreate, response: { 201: EvalCaseRecord } } },
    async (req, reply) => {
      if (req.validationError) throw caseCreateInputError(validationIssues(req.validationError), req.body);
      const { workspaceId } = await getContext(app.container, req);
      return reply.code(201).send(await service.createFromEditor(workspaceId, req.params.id, req.body));
    },
  );

  // ---- skill cases (SPEC-07) ----
  app.get(
    '/skills/:id/eval-cases',
    { schema: { params: IdParams, response: { 200: z.array(EvalCaseRecord) } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.listSkillCases(workspaceId, req.params.id);
    },
  );

  app.post(
    '/skills/:id/eval-cases',
    { attachValidation: true, schema: { params: IdParams, body: EvalCaseCreate, response: { 201: EvalCaseRecord } } },
    async (req, reply) => {
      if (req.validationError) throw caseCreateInputError(validationIssues(req.validationError), req.body);
      const { workspaceId } = await getContext(app.container, req);
      return reply.code(201).send(await service.createSkillCaseFromEditor(workspaceId, req.params.id, req.body));
    },
  );

  app.get(
    '/eval-cases/:id',
    { schema: { params: IdParams, response: { 200: EvalCaseRecord } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.getCaseRecord(workspaceId, req.params.id);
    },
  );

  // Single-case run (SPEC-06 section G): not an eval run — its result is only the case's last result.
  app.post(
    '/eval-cases/:id/check',
    {
      attachValidation: true,
      schema: { params: IdParams, body: CaseCheckBody, response: { 202: z.object({ id: z.string() }) } },
    },
    async (req, reply) => {
      if (req.validationError) throw caseCheckInputError();
      const { workspaceId } = await getContext(app.container, req);
      return reply.code(202).send(await service.startCaseCheck(workspaceId, req.params.id, req.body));
    },
  );

  app.patch(
    '/eval-cases/:id',
    { attachValidation: true, schema: { params: IdParams, body: CasePatchBody, response: { 200: EvalCaseRecord } } },
    async (req) => {
      if (req.validationError) throw casePatchInputError(validationIssues(req.validationError));
      const { workspaceId } = await getContext(app.container, req);
      return service.patchCase(workspaceId, req.params.id, req.body);
    },
  );

  app.delete('/eval-cases/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { workspaceId } = await getContext(app.container, req);
    await service.deleteCase(workspaceId, req.params.id);
    return reply.code(204).send();
  });

  // ---- runs ----
  app.post(
    '/agents/:id/eval-runs',
    {
      attachValidation: true,
      schema: { params: IdParams, body: RunStartBody, response: { 202: z.object({ id: z.string() }) } },
    },
    async (req, reply) => {
      if (req.validationError) throw runStartInputError();
      const { workspaceId } = await getContext(app.container, req);
      return reply.code(202).send(await service.startRun(workspaceId, req.params.id, req.body));
    },
  );

  app.post(
    '/skills/:id/eval-runs',
    {
      attachValidation: true,
      schema: { params: IdParams, body: SkillRunStartBody, response: { 202: z.object({ id: z.string() }) } },
    },
    async (req, reply) => {
      if (req.validationError) throw skillRunStartInputError(validationIssues(req.validationError));
      const { workspaceId } = await getContext(app.container, req);
      return reply.code(202).send(await service.startSkillRun(workspaceId, req.params.id, req.body));
    },
  );

  app.get(
    '/agents/:id/eval-runs',
    { schema: { params: IdParams, response: { 200: z.array(EvalRunSummary) } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.listRuns(workspaceId, req.params.id);
    },
  );

  // Static segment: wins over `/eval-runs/:id`.
  app.get(
    '/eval-runs/compare',
    { schema: { querystring: CompareQuery, response: { 200: EvalCompare } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.compare(workspaceId, req.query.a, req.query.b);
    },
  );

  app.get(
    '/eval-runs/:id',
    { schema: { params: IdParams, response: { 200: EvalRunDetail } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.getRun(workspaceId, req.params.id);
    },
  );

  app.post(
    '/eval-runs/:id/promote',
    { schema: { params: IdParams, response: { 200: EvalPromoteResponse } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.promote(workspaceId, req.params.id);
    },
  );

  // ---- dashboards ----
  app.get(
    '/agents/:id/eval-dashboard',
    { schema: { params: IdParams, response: { 200: EvalAgentDashboard } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.agentDashboard(workspaceId, req.params.id);
    },
  );

  app.get(
    '/skills/:id/eval-dashboard',
    { schema: { params: IdParams, response: { 200: EvalSkillDashboard } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.skillDashboard(workspaceId, req.params.id);
    },
  );

  app.get('/evals/overview', { schema: { response: { 200: EvalOverview } } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.overview(workspaceId);
  });

  app.post('/evals/run-all', { schema: { response: { 200: EvalRunAllResponse } } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.runAll(workspaceId);
  });
}
