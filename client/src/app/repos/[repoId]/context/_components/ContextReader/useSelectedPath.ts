"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { SpecFile } from "@/lib/types";
import { resolveSelection, selectionUrl } from "./helpers";

/**
 * The shown document lives in `?path=`. Without it the first document is shown and its path is
 * written with `router.replace` (no history entry, so Back never bypasses the draft guard).
 */
export function useSelectedPath(docs: SpecFile[]) {
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("path");
  const { path, found } = resolveSelection(requested, docs);

  // Syncs the URL (external system) with the implicit default selection.
  React.useEffect(() => {
    if (requested === null && path !== null) router.replace(selectionUrl(path));
  }, [requested, path, router]);

  const select = React.useCallback((next: string) => router.replace(selectionUrl(next)), [router]);
  return { path, found, select };
}
