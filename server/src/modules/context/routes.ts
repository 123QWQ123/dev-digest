import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  ContextAttachmentSet,
  ContextOwnerKind,
  ContextReindexResponse,
  ContextSyncState,
  SaveContextFileInput,
  SetContextAttachmentsInput,
  SpecFile,
} from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { AppError } from '../../platform/errors.js';
import { createContextService } from './compose.js';

const OwnerParams = z.object({ id: z.string().uuid(), kind: ContextOwnerKind, ownerId: z.string().uuid() });
const FileQuery = z.object({ path: z.string().min(1).max(1024) });

/**
 * Project Context — repo documents (specs/docs/insights markdown) attached to agents and skills.
 *   GET /repos/:id/context                              → document list (no content)
 *   GET /repos/:id/context/file?path=                   → one document with its full text
 *   PUT /repos/:id/context/file { path, content }       → save an existing document's text to the local clone
 *                                                         (400 invalid_path / invalid_content, 422 file_unwritable)
 *   GET /repos/:id/context/attachments/:kind/:ownerId   → the owner's attachment set + effective view
 *   PUT /repos/:id/context/attachments/:kind/:ownerId   → replace the set (array order = order)
 *   POST /repos/:id/context/reindex                     → start or join the resync job (202 { job_id, joined });
 *                                                         429 reindex_throttled, 422 repo_not_cloned, 503 reindex_unavailable
 *   GET /repos/:id/context/sync                         → last clone sync (time + sha) and the newest resync job
 */
export default async function contextRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = createContextService(app.container, app.log, app.container.jobs);

  app.get(
    '/repos/:id/context',
    { schema: { params: IdParams, response: { 200: z.array(SpecFile) } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.list(workspaceId, req.params.id);
    },
  );

  app.get(
    '/repos/:id/context/file',
    { schema: { params: IdParams, querystring: FileQuery, response: { 200: SpecFile } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.file(workspaceId, req.params.id, req.query.path);
    },
  );

  app.put(
    '/repos/:id/context/file',
    { schema: { params: IdParams, body: SaveContextFileInput, response: { 200: SpecFile } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.saveFile(workspaceId, req.params.id, req.body.path, req.body.content);
    },
  );

  app.get(
    '/repos/:id/context/attachments/:kind/:ownerId',
    { schema: { params: OwnerParams, response: { 200: ContextAttachmentSet } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.getAttachments(workspaceId, req.params.id, req.params.kind, req.params.ownerId);
    },
  );

  app.put(
    '/repos/:id/context/attachments/:kind/:ownerId',
    { schema: { params: OwnerParams, body: SetContextAttachmentsInput, response: { 200: ContextAttachmentSet } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.setAttachments(workspaceId, req.params.id, req.params.kind, req.params.ownerId, req.body.paths);
    },
  );

  // No body schema: a body-less POST reaches the validator as null (422).
  app.post(
    '/repos/:id/context/reindex',
    { schema: { params: IdParams, response: { 202: ContextReindexResponse } } },
    async (req, reply) => {
      const { workspaceId } = await getContext(app.container, req);
      try {
        const res = await service.reindex(workspaceId, req.params.id);
        reply.code(202);
        return res;
      } catch (err) {
        if (err instanceof AppError && err.code === 'reindex_throttled') {
          const secs = (err.details as { retry_after_s?: number } | undefined)?.retry_after_s;
          if (secs) reply.header('Retry-After', String(secs));
        }
        throw err;
      }
    },
  );

  app.get(
    '/repos/:id/context/sync',
    { schema: { params: IdParams, response: { 200: ContextSyncState } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.syncState(workspaceId, req.params.id);
    },
  );
}
