import { PROJECT_CONTEXT_BUDGET_DEFAULT, type FeatureModelChoice, type FeatureModelId } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { SettingsRepository } from './repository.js';
import { SettingsService, type SettingsPlatform } from './service.js';
import { resolveFeatureModel } from './feature-models.js';

/** Module composition root: builds the settings service from the app container. */
export function createSettingsService(container: Pick<Container, 'db'> & SettingsPlatform): SettingsService {
  return new SettingsService({ repo: new SettingsRepository(container.db), platform: container });
}

/** Resolves a system feature's provider+model: workspace override, else registry default. */
export type FeatureModelResolver = (
  workspaceId: string,
  id: FeatureModelId,
) => Promise<FeatureModelChoice>;

/** Feature-model lookup for other modules (e.g. conventions) without exposing the repository. */
export function createFeatureModelResolver(container: Pick<Container, 'db'>): FeatureModelResolver {
  const settings = new SettingsRepository(container.db);
  return (workspaceId, id) => resolveFeatureModel(settings, workspaceId, id);
}

/** Workspace token budget for `## Project context`. */
export type ProjectContextBudgetReader = (workspaceId: string) => Promise<number>;

const PROJECT_CONTEXT_BUDGET_KEY = 'project_context_budget';
const PROJECT_CONTEXT_BUDGET_MAX = 100_000;

/**
 * Reads the budget setting for other modules (context). Settings rows carry no defaults, so the
 * default (8000) is applied here; a stored value that is not a whole number in 0–100000 falls back to it.
 */
export function createProjectContextBudgetReader(container: Pick<Container, 'db'>): ProjectContextBudgetReader {
  const settings = new SettingsRepository(container.db);
  return async (workspaceId) => {
    const rows = await settings.list(workspaceId);
    const value = rows.find((r) => r.key === PROJECT_CONTEXT_BUDGET_KEY)?.value;
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= PROJECT_CONTEXT_BUDGET_MAX
      ? value
      : PROJECT_CONTEXT_BUDGET_DEFAULT;
  };
}
