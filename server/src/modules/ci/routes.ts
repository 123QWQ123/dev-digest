import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  CiInstallInput,
  CiInstallResult,
  CiInstallationRow,
  CiOptions,
  CiPreview,
  CiRefreshResult,
  CiRunRow,
  CiRunsQuery,
  CiZip,
} from '@devdigest/shared';
import { z } from 'zod';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { createCiService } from './compose.js';

/**
 * Export to CI (SPEC-09). Nothing here accepts a CI result: runs are pulled from GitHub on refresh.
 *   POST /agents/:id/ci/preview        → files + provider/runner flags (no GitHub call)
 *   POST /agents/:id/ci/install        → commit + PR on devdigest/ci, record the installation
 *   POST /agents/:id/ci/zip            → the same files as a zip (no GitHub call)
 *   GET  /agents/:id/ci/installations  → where the agent is installed
 *   GET  /ci/runs                      → stored CI runs, newest first
 *   POST /ci/refresh                   → pull finished runs from GitHub
 */
export default async function ciRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = createCiService(app.container, app.log);

  app.post(
    '/agents/:id/ci/preview',
    { schema: { params: IdParams, body: CiOptions, response: { 200: CiPreview } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.preview(workspaceId, req.params.id, req.body);
    },
  );

  app.post(
    '/agents/:id/ci/install',
    { schema: { params: IdParams, body: CiInstallInput, response: { 200: CiInstallResult } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.install(workspaceId, req.params.id, req.body);
    },
  );

  app.post(
    '/agents/:id/ci/zip',
    { schema: { params: IdParams, body: CiInstallInput, response: { 200: CiZip } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.zip(workspaceId, req.params.id, req.body);
    },
  );

  app.get(
    '/agents/:id/ci/installations',
    { schema: { params: IdParams, response: { 200: z.array(CiInstallationRow) } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.listInstallations(workspaceId, req.params.id);
    },
  );

  app.get(
    '/ci/runs',
    { schema: { querystring: CiRunsQuery, response: { 200: z.array(CiRunRow) } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.listRuns(workspaceId, { agentId: req.query.agent_id, limit: req.query.limit });
    },
  );

  app.post('/ci/refresh', { schema: { response: { 200: CiRefreshResult } } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.refresh(workspaceId);
  });
}
