import type {
  CreateSkillInput,
  Skill,
  SkillImportPreview,
  SkillStats,
  SkillVersion,
  UpdateSkillInput,
} from '@devdigest/shared';
import { ConflictError, ValidationError } from '../../platform/errors.js';
import { DuplicateSkillNameError, type SkillsRepository } from './repository.js';
import { STATS_WINDOW_DAYS } from '@devdigest/shared';
import {
  cardStats,
  isContentChange,
  toSkillDto,
  toSkillStats,
  toSkillVersionDto,
} from './helpers.js';
import { daysBefore } from '../_shared/domain/period.js';
import { previewSkillImport, SkillImportError } from './domain/import.js';

/** Input of `createExtracted` (the Conventions Extractor's skill). */
export interface ExtractedSkillInput {
  name: string;
  description: string;
  body: string;
  enabled?: boolean;
  evidenceFiles: string[];
}

/**
 * M2 — skills service. CRUD, version history/restore and the import preview.
 * A skill is TEXT ONLY (name, description, type, markdown body): it never runs
 * anything. Returns `undefined` for "not in this workspace" (route → 404).
 */
export class SkillsService {
  constructor(
    private repo: SkillsRepository,
    private now: () => Date = () => new Date(),
  ) {}

  async list(workspaceId: string): Promise<Skill[]> {
    const from = daysBefore(this.now(), STATS_WINDOW_DAYS);
    const [rows, runs, findings] = await Promise.all([
      this.repo.list(workspaceId),
      this.repo.runUsage(workspaceId, from),
      this.repo.findingUsage(workspaceId, from),
    ]);
    const stats = cardStats(runs, findings);
    const empty = { pull_rate: null, accept_rate: null };
    return rows.map((r) => ({ ...toSkillDto(r), stats: stats.get(r.id) ?? empty }));
  }

  /** Stats tab: usage over the last `windowDays`. undefined → 404. */
  async stats(workspaceId: string, id: string, windowDays: number): Promise<SkillStats | undefined> {
    if (!(await this.repo.getById(workspaceId, id))) return undefined;
    // One instant for the answer and for both counts: the range names exactly what is counted.
    const periodStart = daysBefore(this.now(), windowDays);
    const [usedBy, runs, findings] = await Promise.all([
      this.repo.linkedAgents(id),
      this.repo.runUsage(workspaceId, periodStart, id),
      this.repo.findingUsage(workspaceId, periodStart, id),
    ]);
    return toSkillStats(id, windowDays, periodStart, usedBy, runs[0], findings);
  }

  async get(workspaceId: string, id: string): Promise<Skill | undefined> {
    const row = await this.repo.getById(workspaceId, id);
    return row ? toSkillDto(row) : undefined;
  }

  async create(workspaceId: string, input: CreateSkillInput): Promise<Skill> {
    const row = await this.guardDuplicate(() =>
      this.repo.insert({
        workspaceId,
        name: input.name,
        description: input.description,
        type: input.type,
        source: input.source ?? 'manual',
        body: input.body,
        enabled: input.enabled,
        note: input.note ?? (input.source === 'imported' ? 'Imported' : 'Initial version'),
      }),
    );
    return toSkillDto({ ...row, agentNames: [] });
  }

  /**
   * Create a skill built by the Conventions Extractor: always `type: convention`,
   * `source: extracted`, with the evidence files it was derived from. Kept apart
   * from `create` so the public `POST /skills` contract cannot claim `extracted`.
   */
  async createExtracted(workspaceId: string, input: ExtractedSkillInput): Promise<Skill> {
    const row = await this.guardDuplicate(() =>
      this.repo.insert({
        workspaceId,
        name: input.name,
        description: input.description,
        type: 'convention',
        source: 'extracted',
        body: input.body,
        enabled: input.enabled,
        evidenceFiles: input.evidenceFiles,
        note: 'Extracted from repo conventions',
      }),
    );
    return toSkillDto({ ...row, agentNames: [] });
  }

  async update(
    workspaceId: string,
    id: string,
    patch: UpdateSkillInput,
  ): Promise<Skill | undefined> {
    const existing = await this.repo.getById(workspaceId, id);
    if (!existing) return undefined;
    const bumpVersion = isContentChange(existing, patch);
    const { note, ...fields } = patch;
    const row = await this.guardDuplicate(() =>
      this.repo.update(workspaceId, id, fields, { bumpVersion, note: note ?? null }),
    );
    return row ? toSkillDto({ ...row, agentNames: existing.agentNames }) : undefined;
  }

  async delete(workspaceId: string, id: string): Promise<boolean> {
    return this.repo.deleteById(workspaceId, id);
  }

  async listVersions(workspaceId: string, id: string): Promise<SkillVersion[] | undefined> {
    if (!(await this.repo.getById(workspaceId, id))) return undefined;
    return (await this.repo.listVersions(id)).map(toSkillVersionDto);
  }

  async getVersion(
    workspaceId: string,
    id: string,
    version: number,
  ): Promise<SkillVersion | undefined> {
    if (!(await this.repo.getById(workspaceId, id))) return undefined;
    const row = await this.repo.getVersion(id, version);
    return row ? toSkillVersionDto(row) : undefined;
  }

  /**
   * Restore = switch the skill to an existing snapshot (content + version number).
   * Nothing is appended, so the history list doesn't grow; snapshots are immutable,
   * so past eval/trace references to a version stay valid. The next content edit
   * takes the next free version number.
   */
  async restore(workspaceId: string, id: string, version: number): Promise<Skill | undefined> {
    const existing = await this.repo.getById(workspaceId, id);
    if (!existing) return undefined;
    const snap = await this.repo.getVersion(id, version);
    if (!snap) return undefined;
    if (existing.version === version) return toSkillDto(existing);
    const row = await this.guardDuplicate(() => this.repo.switchToVersion(workspaceId, id, snap));
    return row ? toSkillDto({ ...row, agentNames: existing.agentNames }) : undefined;
  }

  /** Parse an uploaded .md/.zip into a preview. Persists nothing. */
  previewImport(filename: string, contentBase64: string): SkillImportPreview {
    const bytes = new Uint8Array(Buffer.from(contentBase64, 'base64'));
    try {
      return previewSkillImport(filename, bytes);
    } catch (err) {
      if (err instanceof SkillImportError) throw new ValidationError(err.message);
      throw err;
    }
  }

  private async guardDuplicate<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof DuplicateSkillNameError) throw new ConflictError(err.message);
      throw err;
    }
  }
}
