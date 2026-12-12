import { eq } from "drizzle-orm";
import { digests, pulls } from "../../db/schema";
import type { Container } from "../../platform/container";

export class DigestsService {
  constructor(private readonly container: Container) {}

  async generate(repoId: string) {
    const prs = await this.container.db.select().from(pulls).where(eq(pulls.repoId, repoId));
    const text = await this.container.llm.complete({ prompt: prs.map((p) => p.title).join("\n") });
    const [row] = await this.container.db
      .insert(digests)
      .values({ repoId, text, prCount: prs.length })
      .returning();
    return row;
  }
}
