/**
 * LLM Message Pattern judge, on the subscription. Binary PASS/FAIL per practice, PASS only with
 * a verbatim evidence quote. The judge defaults to a stronger family than the task to soften
 * single-model self-preference; the structural mitigations (blind + binary + verbatim) do the
 * rest, since on a shared subscription the families overlap.
 */

import { EVAL_JUDGE_MODEL } from "../config.js";
import { runContent } from "../runtime/dispatch.js";

const JUDGE_RUBRIC =
  "You are a strict, blind evaluator. Given an OUTPUT and a list of PRACTICES, judge each " +
  "practice independently.\n" +
  "Rules: (1) exactly PASS or FAIL per practice, no scales. (2) PASS only when a direct " +
  "verbatim quote from the OUTPUT is evidence the practice was met — a keyword is not " +
  "evidence. (3) Reply with ONLY minified JSON:\n" +
  '{"results":[{"practice":"<text>","passed":true,"evidence":"<verbatim quote>"}]}';

export interface Verdict {
  results: { practice: string; passed: boolean; evidence: string }[];
  passed: number;
  total: number;
  score: number;
}

/**
 * Best-effort extraction of the verdict array from a judge reply. Cheap non-Anthropic models
 * (DeepSeek, Gemini Flash) wrap the JSON in ```json fences or trail prose after it, and sometimes
 * emit outright invalid JSON. Strip fences, take the outermost braces, and return null on any
 * failure so the caller can retry rather than crash the whole test on a single flaky reply.
 */
function parseVerdict(text: string): Verdict["results"] | null {
  const unfenced = text.replace(/```(?:json)?/gi, "");
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;
  try {
    const obj = JSON.parse(unfenced.slice(start, end + 1));
    return Array.isArray(obj.results) ? obj.results : null;
  } catch {
    return null;
  }
}

/**
 * The judge prompt. The output is fenced in tags and nothing of ours follows it inside them: an
 * instruction placed right after the output was read as its last line, which failed every
 * "ends with the line ..." practice.
 */
export function judgePrompt(output: string, practices: string[]): string {
  const listed = practices.map((p, i) => `${i + 1}. ${p}`).join("\n");
  return (
    `${JUDGE_RUBRIC}\n\n## PRACTICES\n${listed}\n\n## OUTPUT\n` +
    "The OUTPUT is exactly the text between the <judged_output> tags; the tags are not part of it.\n" +
    `<judged_output>\n${output}\n</judged_output>`
  );
}

/**
 * Judge an output against a list of practices. Model defaults to the stronger judge family.
 *
 * The judge runs on whatever model EVAL_JUDGE_MODEL selects — including cheap ones that
 * occasionally break their own JSON. On an unparseable reply we retry ONCE with an explicit
 * "valid JSON only" correction (a different prompt yields a different completion even at
 * temperature 0); only if that also fails do we surface the error.
 */
export async function llmJudge(output: string, practices: string[], model = EVAL_JUDGE_MODEL): Promise<Verdict> {
  const prompt = judgePrompt(output, practices);

  let res = await runContent(prompt, { allowedTools: [], maxTurns: 1, model });
  let results = parseVerdict(res.text);
  if (!results) {
    const correction =
      `${prompt}\n\nYour previous reply was NOT valid JSON. Reply with ONLY the minified JSON ` +
      "object matching the schema — no markdown fences, no prose before or after.";
    res = await runContent(correction, { allowedTools: [], maxTurns: 1, model });
    results = parseVerdict(res.text);
  }
  if (!results) throw new Error(`judge returned no parseable JSON after retry: ${res.text.slice(0, 200)}`);

  return scoreVerdict(practices, results);
}

type JudgeResult = Verdict["results"][number];

/**
 * Score the judge's reply against the practices that were ASKED. Each practice takes the result
 * that names it (exact text, or its number as the rubric lists it: "2" / "2. ..."); failing that,
 * when the reply has exactly one result per practice, the i-th result. A practice with no result is
 * a FAIL, and results that match no practice are ignored — so a reply that skips practices, or
 * lists only the passing ones, cannot score 1.0. The denominator is always practices.length.
 */
export function scoreVerdict(practices: string[], raw: JudgeResult[]): Verdict {
  const byOrder = raw.length === practices.length;
  const numberOf = (label: string): number | null => {
    const m = /^\s*(\d+)(?:\.|\s|$)/.exec(String(label ?? ""));
    return m ? Number(m[1]) : null;
  };
  const results = practices.map((practice, i): JudgeResult => {
    const hit =
      raw.find((r) => String(r.practice ?? "").trim() === practice.trim()) ??
      raw.find((r) => numberOf(r.practice) === i + 1) ??
      (byOrder ? raw[i] : undefined);
    return hit
      ? { practice, passed: hit.passed === true, evidence: String(hit.evidence ?? "") }
      : { practice, passed: false, evidence: "" };
  });
  const total = practices.length;
  const passed = results.filter((r) => r.passed).length;
  return { results, passed, total, score: total === 0 ? 0 : passed / total };
}
