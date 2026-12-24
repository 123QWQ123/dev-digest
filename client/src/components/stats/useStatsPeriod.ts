"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { StatsPeriod } from "@devdigest/shared";
import { parsePeriod } from "./period";

/** The period lives in the URL; setting it keeps the other query parameters. */
export function useStatsPeriod() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const setPeriod = (next: StatsPeriod) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("period", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  return { period: parsePeriod(searchParams.get("period")), setPeriod };
}
