/* Project Context — /repos/:repoId/context. Read-only catalog of the repo's
   specs / docs / insights markdown, and which agents and skills attach each one. */
"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AppShell } from "@/components/app-shell";
import { RepoNotFound } from "@/components/repo-not-found";
import { useRepoNotFound } from "@/lib/repo-context";
import { ContextCatalog } from "./_components/ContextCatalog";

export default function ProjectContextPage() {
  const t = useTranslations("context.page");
  const { repoId } = useParams<{ repoId: string }>();
  const repoNotFound = useRepoNotFound(repoId);

  return (
    <AppShell crumb={[{ label: t("crumb") }]}>
      {repoNotFound ? <RepoNotFound /> : <ContextCatalog repoId={repoId} />}
    </AppShell>
  );
}
