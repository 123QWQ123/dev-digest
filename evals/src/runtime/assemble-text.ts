/**
 * The text a case is judged on. The SDK's `result` is only the LAST text block of the final
 * message, so an answer written as "the test file" + "a short summary" in two blocks would be
 * judged on the summary alone. Every assistant text block, in order, is the real answer; `result`
 * is only a fallback for a run that produced no text blocks we saw.
 */
export function assembleText(textParts: string[], resultText: string): string {
  const joined = textParts.join("\n");
  return joined.trim() ? joined : resultText;
}
