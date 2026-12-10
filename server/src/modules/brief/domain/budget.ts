import type { BriefTrimmedInput } from '@devdigest/shared';
import { buildBriefPrompt, renderBriefBlocks, type BriefPromptInput } from '@devdigest/reviewer-core';

export type BudgetResult =
  | { ok: true; input: BriefPromptInput; trimmed: BriefTrimmedInput[]; inputTokens: number }
  | { ok: false; trimmed: BriefTrimmedInput[] };

/** First `n` UTF-16 units of `text`, never ending in an unpaired high surrogate. */
function clip(text: string, n: number): string {
  const head = text.slice(0, n);
  const last = head.charCodeAt(head.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? head.slice(0, -1) : head;
}

/** Largest `n` in [lo, hi] with `fits(n)`; `lo` when none fits (monotone predicate, binary search). */
function largest(lo: number, hi: number, fits: (n: number) => boolean): number {
  let a = lo;
  let b = hi;
  while (a < b) {
    const mid = Math.ceil((a + b) / 2);
    if (fits(mid)) a = mid;
    else b = mid - 1;
  }
  return a;
}

/**
 * Fit the model input into `max` tokens (AC-9), trimming in this order: (1) attached documents, last
 * first; (2) blast callers; (3) linked issue text; (4) PR description; (5) per-file stats, keeping the
 * files with the most changed lines. Each rendered block is counted once (cached by text); the result
 * is confirmed with ONE exact count over the final messages (AC-44). Still over after step 5 → `ok:false`.
 */
export function fitBudget(input: BriefPromptInput, count: (text: string) => number, max: number): BudgetResult {
  const cache = new Map<string, number>();
  const counted = (text: string): number => {
    let n = cache.get(text);
    if (n === undefined) cache.set(text, (n = count(text)));
    return n;
  };
  const exact = (i: BriefPromptInput): number =>
    buildBriefPrompt(i).reduce((n, m) => n + counted(m.content), 0);

  // Fixed part (system prompt + section header + separators of the two mandatory blocks) measured
  // once; every further block adds its own count plus one separator.
  const bare: BriefPromptInput = { title: '', files: [] };
  const bareBlocks = renderBriefBlocks(bare);
  const separator = counted('\n\n');
  const overhead = exact(bare) - bareBlocks.reduce((n, b) => n + counted(b.text), 0);
  const estimate = (i: BriefPromptInput): number => {
    const blocks = renderBriefBlocks(i);
    return overhead + blocks.reduce((n, b) => n + counted(b.text), 0) + (blocks.length - bareBlocks.length) * separator;
  };

  let current = input;
  const trimmed: BriefTrimmedInput[] = [];
  let slack = 0;

  for (let round = 0; round < 4; round++) {
    const target = max - slack;
    const fits = (i: BriefPromptInput): boolean => estimate(i) <= target;
    let cand = current;
    const note = (k: BriefTrimmedInput): void => {
      if (!trimmed.includes(k)) trimmed.push(k);
    };

    // 1. documents, last first
    if (!fits(cand) && cand.docs?.length) {
      const docs = cand.docs;
      const keep = largest(0, docs.length, (n) => fits({ ...cand, docs: docs.slice(0, n) }));
      cand = { ...cand, docs: docs.slice(0, keep) };
      note('documents');
    }
    // 2. blast callers
    if (!fits(cand) && cand.blast?.callers.length) {
      const blast = cand.blast;
      const keep = largest(0, blast.callers.length, (n) =>
        fits({ ...cand, blast: { ...blast, callers: blast.callers.slice(0, n) } }),
      );
      cand = { ...cand, blast: { ...blast, callers: blast.callers.slice(0, keep) } };
      note('blast_callers');
    }
    // 3. linked issue text
    if (!fits(cand) && cand.issue?.text) {
      const issue = cand.issue;
      const keep = largest(0, issue.text.length, (n) => fits({ ...cand, issue: { ...issue, text: clip(issue.text, n) } }));
      cand = { ...cand, issue: { ...issue, text: clip(issue.text, keep) } };
      note('issue');
    }
    // 4. PR description
    if (!fits(cand) && cand.description) {
      const text = cand.description;
      const keep = largest(0, text.length, (n) => fits({ ...cand, description: clip(text, n) }));
      cand = { ...cand, description: clip(text, keep) };
      note('description');
    }
    // 5. per-file stats: the files with the most changed lines (at least one)
    if (!fits(cand) && cand.files.length > 1) {
      const files = cand.files;
      const ranked = files
        .map((f, i) => ({ i, churn: f.additions + f.deletions }))
        .sort((a, b) => b.churn - a.churn || a.i - b.i);
      const pick = (n: number) => {
        const keepIdx = new Set(ranked.slice(0, n).map((r) => r.i));
        return files.filter((_, i) => keepIdx.has(i));
      };
      const keep = largest(1, files.length, (n) => fits({ ...cand, files: pick(n) }));
      cand = { ...cand, files: pick(keep) };
      note('file_stats');
    }

    const tokens = exact(cand);
    if (tokens <= max) return { ok: true, input: cand, trimmed, inputTokens: tokens };
    // The per-block sum under-counted (tokens merge across block boundaries): tighten and retry.
    slack += tokens - max;
    current = cand;
  }
  return { ok: false, trimmed };
}
