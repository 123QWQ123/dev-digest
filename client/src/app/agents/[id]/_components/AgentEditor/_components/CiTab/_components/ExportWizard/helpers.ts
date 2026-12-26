import type { CiPreview } from "@devdigest/shared";

/** The editable workflow file of a preview ('' when absent). */
export function workflowOf(preview: CiPreview): string {
  return preview.files.find((f) => f.editable)?.contents ?? "";
}

/** Only http(s) links are rendered as hrefs (a `javascript:` URL would be an XSS vector). */
export function safePrUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}
