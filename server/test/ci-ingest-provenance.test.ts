import { describe, expect, it } from 'vitest';
import type { CiResultArtifact } from '@devdigest/shared';
import { runProvenance } from '../src/modules/ci/domain/ingest.js';

const base: CiResultArtifact = {
  findings_count: 1,
  critical: 1,
  warning: 0,
  suggestion: 0,
  cost_usd: 0.001,
  duration_ms: 1200,
  agent: 'Security Reviewer',
  pr_number: 7,
};

describe('runProvenance (CI run provenance, PDF L07 p.24)', () => {
  it('takes the model, manifest sha, runner and Node versions the CI run reported', () => {
    const sha = 'a'.repeat(64);
    const out = runProvenance(
      { ...base, version: '2', model: 'deepseek/deepseek-v4-flash', manifest_sha: sha, node_version: 'v22.11.0' },
      'studio/current-model',
    );
    // Expected: what the runner actually used wins over the studio's current agent config.
    expect(out).toEqual({
      model: 'deepseek/deepseek-v4-flash',
      manifestSha: sha,
      runnerVersion: '2',
      nodeVersion: 'v22.11.0',
    });
  });

  it('falls back to the agent model and nulls for an artifact from an older runner', () => {
    // Expected: an artifact without provenance fields keeps the studio model and stores no versions.
    expect(runProvenance({ ...base, version: '1' }, 'studio/current-model')).toEqual({
      model: 'studio/current-model',
      manifestSha: null,
      runnerVersion: '1',
      nodeVersion: null,
    });
  });

  it('falls back entirely when the run has no artifact', () => {
    // Expected: a run without a result still records the agent model; nothing else is known.
    expect(runProvenance(null, 'studio/current-model')).toEqual({
      model: 'studio/current-model',
      manifestSha: null,
      runnerVersion: null,
      nodeVersion: null,
    });
  });
});
