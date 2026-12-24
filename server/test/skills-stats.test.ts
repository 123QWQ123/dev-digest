import { describe, it, expect } from 'vitest';
import type { SkillsRepository } from '../src/modules/skills/repository.js';
import { SkillsService } from '../src/modules/skills/service.js';

/** Skill stats on a fixed clock, with a repository that has no runs (SPEC-10). */

const NOW = new Date('2026-01-15T10:00:00.000Z');

// Only the four reads of `stats` exist; the fake is the database boundary of the service.
const repo = {
  getById: async () => ({ id: 's1' }),
  linkedAgents: async () => [],
  runUsage: async () => [],
  findingUsage: async () => [],
} as unknown as SkillsRepository;

describe('skill stats period', () => {
  it.each([
    [1, '2026-01-14T10:00:00.000Z'],
    [7, '2026-01-08T10:00:00.000Z'],
    [30, '2025-12-16T10:00:00.000Z'],
  ])('AC-28: period_start is now minus %i × 24 h', async (days, start) => {
    const stats = await new SkillsService(repo, () => NOW).stats('w1', 's1', days);

    // the range on the skill tab starts that many days before the moment of the request
    expect(stats?.period_start).toBe(start);
  });

  /** The fake above, also noting the instant each usage query counts from. */
  function recordingRepo() {
    const countedFrom: Date[] = [];
    const usage = async (_workspaceId: string, from: Date) => {
      countedFrom.push(from);
      return [];
    };
    const recording = { ...repo, list: async () => [], runUsage: usage, findingUsage: usage };
    return { countedFrom, repo: recording as unknown as SkillsRepository };
  }

  it('R5-3: both usage queries of the tab count from the instant returned as period_start', async () => {
    const { countedFrom, repo } = recordingRepo();

    const stats = await new SkillsService(repo, () => NOW).stats('w1', 's1', 7);

    // runs and findings share the start the range names, so no other clock can move it
    expect(countedFrom).toEqual([new Date(stats!.period_start), new Date(stats!.period_start)]);
  });

  it('R5-3: the cards of the skill list still count the last 30 days, on the same clock', async () => {
    const { countedFrom, repo } = recordingRepo();

    await new SkillsService(repo, () => NOW).list('w1');

    // 30 × 24 h before the moment of the request, for runs and for findings
    expect(countedFrom).toEqual([new Date('2025-12-16T10:00:00.000Z'), new Date('2025-12-16T10:00:00.000Z')]);
  });
});
