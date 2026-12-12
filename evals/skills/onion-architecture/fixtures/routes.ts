import type { FastifyInstance } from "fastify";
import { eq, desc } from "drizzle-orm";
import { z } from "zod";
import { digests } from "../../db/schema";
import type { Container } from "../../platform/container";
import { DigestsService } from "./service";

export async function digestsRoutes(app: FastifyInstance, container: Container) {
  const service = new DigestsService(container);

  app.get("/api/repos/:repoId/digests", async (req) => {
    const { repoId } = z.object({ repoId: z.string().uuid() }).parse(req.params);
    const rows = await container.db
      .select()
      .from(digests)
      .where(eq(digests.repoId, repoId))
      .orderBy(desc(digests.createdAt))
      .limit(20);
    return rows;
  });

  app.post("/api/repos/:repoId/digests", async (req) => {
    const { repoId } = z.object({ repoId: z.string().uuid() }).parse(req.params);
    return service.generate(repoId);
  });
}
