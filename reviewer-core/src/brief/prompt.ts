import type { ChatMessage } from '@devdigest/shared';
import { INJECTION_GUARD, wrapUntrusted } from '../prompt.js';
import type { BriefFileFact } from './schema.js';

/** Already-capped facts the brief model reads. No I/O, no hunk bodies. */
export interface BriefPromptInput {
  title: string;
  description?: string;
  /** Stored intent of the PR, when there is one. */
  intent?: { intent: string; in_scope: string[]; out_of_scope: string[] };
  /** Blast radius: summary, changed symbols and caller files with lines. */
  blast?: {
    summary: string;
    changed_symbols: { name: string; file: string; kind: string }[];
    callers: { symbol: string; name: string; file: string; line: number }[];
  };
  issue?: { ref: string; text: string };
  /** Attached project documents (plan / spec / conventions), in path order. */
  docs?: { path: string; text: string }[];
  files: BriefFileFact[];
}

/** One rendered untrusted block; `key` names the input kind (used for trimming). */
export interface BriefBlock {
  key: 'title' | 'description' | 'intent' | 'blast' | 'issue' | 'document' | 'files';
  text: string;
}

/** Trusted instructions of the brief generator. */
export const BRIEF_SYSTEM_PROMPT = [
  'You write a short PR BRIEF that tells a reviewer where the risk is and where to start reading.',
  'You are given only pre-computed facts about the pull request: title, description, stored intent, blast radius (changed symbols and caller files with lines), a linked issue, project documents, and per-file stats (path, role, added/deleted line counts, added line ranges). You never see the code itself.',
  'Produce:',
  '- summary: two or three sentences — what the PR does and why it matters.',
  '- risks: at most 8 risk areas, most severe first. Each has kind, title, explanation, severity (high|medium|low) and refs.',
  '- review_focus: at most 10 items in the order a reviewer should read them: file, line (or null), reason.',
  'Rules: every file in refs and review_focus must be a path that appears in the provided file list or caller list; use a line only when it comes from a listed range or caller line, otherwise null. Do not invent files, symbols, lines or behaviour; do not guess what the code does beyond the facts. When facts are missing, say less rather than speculate. Output only the structured result.',
].join('\n');

const fileLine = (f: BriefFileFact): string => {
  const ranges = f.ranges.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(',');
  const patch = f.has_patch ? '' : ' no-patch';
  return `${f.path} [${f.role}] +${f.additions} -${f.deletions}${ranges ? ` added-lines:${ranges}` : ''}${patch}`;
};

/**
 * Render every fact as a delimiter-wrapped untrusted block, one string per block, so
 * the server can count tokens per block once and trim by kind. Order is the prompt order.
 */
export function renderBriefBlocks(input: BriefPromptInput): BriefBlock[] {
  const blocks: BriefBlock[] = [{ key: 'title', text: wrapUntrusted('title', input.title) }];
  if (input.description?.trim()) {
    blocks.push({ key: 'description', text: wrapUntrusted('description', input.description) });
  }
  if (input.intent) {
    const i = input.intent;
    const text = [
      `intent: ${i.intent}`,
      `in scope: ${i.in_scope.join('; ')}`,
      `out of scope: ${i.out_of_scope.join('; ')}`,
    ].join('\n');
    blocks.push({ key: 'intent', text: wrapUntrusted('intent', text) });
  }
  if (input.blast) {
    const b = input.blast;
    const text = [
      `summary: ${b.summary}`,
      ...b.changed_symbols.map((s) => `changed ${s.kind} ${s.name} (${s.file})`),
      ...b.callers.map((c) => `caller ${c.name} of ${c.symbol} at ${c.file}:${c.line}`),
    ].join('\n');
    blocks.push({ key: 'blast', text: wrapUntrusted('blast-radius', text) });
  }
  if (input.issue?.text.trim()) {
    blocks.push({ key: 'issue', text: wrapUntrusted(`issue-${input.issue.ref}`, input.issue.text) });
  }
  for (const d of input.docs ?? []) {
    blocks.push({ key: 'document', text: wrapUntrusted(`doc-${d.path}`, d.text) });
  }
  blocks.push({ key: 'files', text: wrapUntrusted('files', input.files.map(fileLine).join('\n')) });
  return blocks;
}

/** Build the brief messages. Every fact is delimiter-wrapped untrusted data. */
export function buildBriefPrompt(input: BriefPromptInput): ChatMessage[] {
  const blocks = renderBriefBlocks(input).map((b) => b.text);
  return [
    { role: 'system', content: `${BRIEF_SYSTEM_PROMPT}\n\n${INJECTION_GUARD}` },
    { role: 'user', content: `## PR facts\n\n${blocks.join('\n\n')}` },
  ];
}
