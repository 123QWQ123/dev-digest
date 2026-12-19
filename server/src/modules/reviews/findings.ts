import type { FindingActionKind, MemoryRecord } from '@devdigest/shared';
import { AppError, NotFoundError } from '../../platform/errors.js';
import type { ReviewRepository } from './repository.js';
import { findingRowToDto, memoryRowToDto, type ReviewDtoFinding } from './helpers.js';
import { LEARNED_RECORD, learnContent, learnSources } from './domain/learn.js';
import { redactSecrets } from './redact.js';

/**
 * Finding actions: accept / dismiss here; `learn` has its own entry point
 * (`learnFinding`) because it creates a memory record and answers 201 / 200.
 */
export async function actOnFinding(
  repo: ReviewRepository,
  workspaceId: string,
  findingId: string,
  action: FindingActionKind,
): Promise<{ finding: ReviewDtoFinding }> {
  const ctx = await repo.findingContext(findingId);
  if (!ctx || ctx.pull.workspaceId !== workspaceId) {
    throw new NotFoundError('Finding not found');
  }

  switch (action) {
    case 'accept': {
      const row = await repo.setFindingAccepted(findingId, new Date());
      return { finding: findingRowToDto(row!) };
    }
    case 'dismiss': {
      const row = await repo.setFindingDismissed(findingId, new Date());
      return { finding: findingRowToDto(row!) };
    }
    default:
      throw new AppError('invalid_action', `Action '${action}' is not available in the starter`, 400);
  }
}

/**
 * Learn (SPEC-08 AC-35 – AC-37): store the finding as a draft repo-scoped learning.
 * Idempotent per finding: a second call returns the existing record with `created: false`.
 * Known credential formats in the text are redacted before the record is stored.
 */
export async function learnFinding(
  repo: ReviewRepository,
  workspaceId: string,
  userId: string,
  findingId: string,
): Promise<{ memory: MemoryRecord; created: boolean }> {
  const ctx = await repo.findingContext(findingId);
  if (!ctx || ctx.pull.workspaceId !== workspaceId) {
    throw new NotFoundError('Finding not found');
  }
  const existing = await repo.memoryForFinding(workspaceId, findingId);
  if (existing) return { memory: memoryRowToDto(existing), created: false };

  const { finding, review, pull } = ctx;
  const inserted = await repo.insertLearned({
    ...LEARNED_RECORD,
    workspaceId,
    repoId: pull.repoId,
    findingId,
    // The text can quote a credential from the PR, and memory.jsonl is committed to the repo.
    content: redactSecrets(learnContent(finding)),
    author: await repo.userName(userId),
    sources: learnSources(finding, review, pull),
  });
  if (inserted) return { memory: memoryRowToDto(inserted), created: true };
  // A concurrent Learn won the unique index: answer with its record.
  const winner = await repo.memoryForFinding(workspaceId, findingId);
  if (!winner) throw new AppError('learn_failed', 'Could not save the memory record', 500);
  return { memory: memoryRowToDto(winner), created: false };
}
