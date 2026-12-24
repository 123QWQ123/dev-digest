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
});
