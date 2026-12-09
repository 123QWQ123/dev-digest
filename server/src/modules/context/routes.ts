import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ContextAttachmentSet, ContextOwnerKind, SetContextAttachmentsInput, SpecFile } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { createContextService } from './compose.js';

const OwnerParams = z.object({ id: z.string().uuid(), kind: ContextOwnerKind, ownerId: z.string().uuid() });
const FileQuery = z.object({ path: z.string().min(1).max(1024) });

/**
 * Project Context — repo documents (specs/docs/insights markdown) attached to agents and skills.
 *   GET /repos/:id/context                              → document list (no content)
 *   GET /repos/:id/context/file?path=                   → one document with its full text
 *   GET /repos/:id/context/attachments/:kind/:ownerId   → the owner's attachment set + budget view
 *   PUT /repos/:id/context/attachments/:kind/:ownerId   → replace the set (array order = order)
 */
export default async function contextRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = createContextService(app.container, app.log);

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
}
