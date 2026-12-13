import { randomUUID } from 'node:crypto';

export type Severity = 'high' | 'medium' | 'low';

export interface Finding {
  file: string;
  line: number;
  severity: Severity;
  message: string;
}

export interface TextProvider {
  complete(input: { system: string; user: string }): Promise<string>;
}

export interface Digest {
  id: string;
  generatedAt: string;
  summary: string;
  counts: Record<Severity, number>;
}

const RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export const DIGEST_SYSTEM_PROMPT = 'Summarize these code review findings in two sentences.';

export async function buildDigest(provider: TextProvider, findings: Finding[]): Promise<Digest> {
  const counts: Record<Severity, number> = { high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity]++;

  if (findings.length === 0) {
    return { id: randomUUID(), generatedAt: new Date().toISOString(), summary: 'No findings.', counts };
  }

  const ordered = [...findings].sort((a, b) => RANK[a.severity] - RANK[b.severity]);
  const user = ordered.map((f) => `- [${f.severity}] ${f.file}:${f.line} ${f.message}`).join('\n');
  const text = await provider.complete({ system: DIGEST_SYSTEM_PROMPT, user });

  return { id: randomUUID(), generatedAt: new Date().toISOString(), summary: text.trim(), counts };
}
