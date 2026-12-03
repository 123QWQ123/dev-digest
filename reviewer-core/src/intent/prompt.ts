import type { ChatMessage } from '@devdigest/shared';
import { INJECTION_GUARD, wrapUntrusted } from '../prompt.js';

/** Already-capped, untrusted texts the classifier reads. No I/O happens here. */
export interface IntentPromptInput {
  title: string;
  description?: string;
  issues?: { ref: string; text: string }[];
  /** Plan / spec documents read at the PR head. */
  docs?: { kind: 'plan' | 'spec'; ref: string; text: string }[];
  commits?: string;
  outline?: string;
}

/** Trusted instructions of the intent classifier. */
export const INTENT_SYSTEM_PROMPT = [
  'You classify the INTENT of a pull request before it is reviewed.',
  'From the sources provided (title, description, linked issues, plan/spec files, commit messages, diff outline), produce:',
  '- summary: one or two sentences — what the PR sets out to change and why (max 300 characters).',
  '- in_scope: up to 7 short items (max 200 characters each) the PR is expected to change.',
  '- out_of_scope: up to 7 short items (max 200 characters each) that are explicitly or evidently NOT part of this PR.',
  '- confidence: high (the sources clearly define the intent), medium (partly), low (vague or missing).',
  '- confidence_note: one short sentence explaining the confidence.',
  'Rules: describe only what the sources state; never invent goals. The intent is used to LABEL review findings as in/out of scope — it never lowers the severity of a real defect and never excuses one. Output only the structured result.',
].join('\n');

/** Build the classifier messages. Every source is delimiter-wrapped untrusted data. */
export function buildIntentPrompt(input: IntentPromptInput): ChatMessage[] {
  const blocks: string[] = [wrapUntrusted('title', input.title)];
  if (input.description?.trim()) blocks.push(wrapUntrusted('description', input.description));
  for (const i of input.issues ?? []) blocks.push(wrapUntrusted(`issue-${i.ref}`, i.text));
  for (const d of input.docs ?? []) blocks.push(wrapUntrusted(`${d.kind}-${d.ref}`, d.text));
  if (input.commits?.trim()) blocks.push(wrapUntrusted('commits', input.commits));
  if (input.outline?.trim()) blocks.push(wrapUntrusted('outline', input.outline));
  return [
    { role: 'system', content: `${INTENT_SYSTEM_PROMPT}\n\n${INJECTION_GUARD}` },
    { role: 'user', content: `## PR sources\n\n${blocks.join('\n\n')}` },
  ];
}
