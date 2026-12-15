import { and, asc, count, eq, sql } from 'drizzle-orm';
import type { Db } from '../../../db/client.js';
import * as t from '../../../db/schema.js';
import type { HostCandidate } from '../domain/skill-host.js';
import type { SkillForEval, SkillWithCases } from '../ports.js';

/** Read-only skill lookups for SPEC-07 (the evals repository already reads findings / PRs the same way). */

export async function getSkill(db: Db, workspaceId: string, skillId: string): Promise<SkillForEval | undefined> {
  const [row] = await db
    .select({
      id: t.skills.id,
      name: t.skills.name,
      body: t.skills.body,
      version: t.skills.version,
      enabled: t.skills.enabled,
    })
    .from(t.skills)
    .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, skillId)));
  return row;
}

/**
 * Skills that were in the prompt of the review a finding came from. `run_skills` is co-occurrence,
 * not attribution (S7 edge): the user picks which of them owns the case.
 */
export async function reviewSkills(
  db: Db,
  workspaceId: string,
  findingId: string,
): Promise<{ id: string; name: string }[]> {
  return db
    .selectDistinct({ id: t.skills.id, name: t.skills.name })
    .from(t.findings)
    .innerJoin(t.reviews, eq(t.findings.reviewId, t.reviews.id))
    .innerJoin(t.runSkills, eq(t.runSkills.runId, t.reviews.runId))
    .innerJoin(t.skills, eq(t.skills.id, t.runSkills.skillId))
    .where(
      and(
        eq(t.findings.id, findingId),
        eq(t.reviews.workspaceId, workspaceId),
        eq(t.skills.workspaceId, workspaceId),
      ),
    )
    .orderBy(asc(t.skills.name), asc(t.skills.id));
}

/** Every agent of the workspace (disabled ones too) with whether the skill is in its effective set. */
export async function hostCandidates(db: Db, workspaceId: string, skillId: string): Promise<HostCandidate[]> {
  const rows = await db
    .select({
      id: t.agents.id,
      name: t.agents.name,
      version: t.agents.version,
      effective: sql<boolean>`bool_or(${t.agentSkills.enabled} AND ${t.skills.enabled})`,
    })
    .from(t.agents)
    .leftJoin(
      t.agentSkills,
      and(eq(t.agentSkills.agentId, t.agents.id), eq(t.agentSkills.skillId, skillId)),
    )
    .leftJoin(t.skills, eq(t.skills.id, t.agentSkills.skillId))
    .where(eq(t.agents.workspaceId, workspaceId))
    .groupBy(t.agents.id);
  return rows.map((r) => ({ id: r.id, name: r.name, version: r.version, hasSkillEffective: r.effective === true }));
}

/** Skills with at least one case, with their case counts (Eval Dashboard "Skills"). */
export async function skillsWithCases(db: Db, workspaceId: string): Promise<SkillWithCases[]> {
  const rows = await db
    .select({
      id: t.skills.id,
      name: t.skills.name,
      total: count(),
      confirmed: sql<number>`count(*) filter (where ${t.evalCases.status} = 'confirmed')`,
    })
    .from(t.evalCases)
    .innerJoin(t.skills, eq(t.skills.id, t.evalCases.ownerId))
    .where(
      and(
        eq(t.evalCases.workspaceId, workspaceId),
        eq(t.evalCases.ownerKind, 'skill'),
        eq(t.skills.workspaceId, workspaceId),
      ),
    )
    .groupBy(t.skills.id)
    .orderBy(asc(t.skills.name), asc(t.skills.id));
  return rows.map((r) => ({ id: r.id, name: r.name, total: Number(r.total), confirmed: Number(r.confirmed) }));
}
