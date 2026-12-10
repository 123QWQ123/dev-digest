"use client";

import React from "react";
import {
  DiffViewer,
  alignGroups,
  diffSummary,
  fileFindingLines,
  reviewRanFor,
  roundFindings,
} from "@/components/diff-viewer";
import type { DiffCommentApi, DiffFindingsApi, DiffTarget } from "@/components/diff-viewer";
import { usePrComments, useCreatePrComment, usePrReviews, useFindingAction } from "@/lib/hooks/reviews";
import { useSmartDiff } from "@/lib/hooks/smart-diff";
import { notify } from "@/lib/toast";
import type { PrFile } from "@devdigest/shared";
import { DiffToolbar, type DiffOrder } from "./_components/DiffToolbar";

interface DiffTabProps {
  prId: string | null;
  filesCount: number;
  files: PrFile[];
  /** Inline commenting is offered only on open PRs (GitHub rejects otherwise). */
  canComment?: boolean;
  /** Smart (role groups, default) or Original (GitHub's flat list); lives in `?order`. */
  order?: DiffOrder;
  onOrderChange?: (order: DiffOrder) => void;
  /** For github.com links on finding cards ("owner/repo" + head sha); null = no link. */
  repoFullName?: string | null;
  headSha?: string | null;
  /** Open at this file/line (PR Brief link); matched against `files` by the caller. */
  target?: DiffTarget | null;
  /** The user activated a card, group or toolbar control other than the target. */
  onTargetDismiss?: () => void;
}

export function DiffTab({
  prId,
  filesCount,
  files,
  canComment,
  order = "smart",
  onOrderChange,
  repoFullName = null,
  headSha = null,
  target = null,
  onTargetDismiss,
}: DiffTabProps) {
  const { data: comments } = usePrComments(prId);
  const create = useCreatePrComment(prId);
  const { data: reviews } = usePrReviews(prId);
  const { data: smartDiff } = useSmartDiff(prId);
  const action = useFindingAction();
  // One toggle for GitHub comments AND review finding cards; shown by default.
  const [showComments, setShowComments] = React.useState(true);

  // The round is chosen by the server (single owner of the rule); cards come from the reviews cache.
  const roundIds = smartDiff?.round_review_ids;
  const findings = React.useMemo(
    () => roundFindings(reviews ?? [], roundIds ?? []),
    [reviews, roundIds],
  );
  const reviewRan = reviewRanFor(reviews ?? [], roundIds);
  // Loading, error or a stale file set → null → the flat Original list.
  const groups = React.useMemo(
    () => (order === "smart" && smartDiff ? alignGroups(files, smartDiff) : null),
    [order, smartDiff, files],
  );

  const toggleCount = (comments?.length ?? 0) + findings.length;

  const commenting: DiffCommentApi = {
    comments: comments ?? [],
    canComment: !!canComment && !!prId,
    showComments,
    posting: create.isPending,
    onSubmit: async (input) => {
      try {
        const res = await create.mutateAsync(input);
        setShowComments(true); // a just-posted comment shouldn't stay hidden
        return res;
      } catch (err) {
        notify.error(err instanceof Error ? err.message : "Couldn't post the comment to GitHub.");
        throw err;
      }
    },
  };

  const findingsApi: DiffFindingsApi = {
    findings,
    fileFindingLines: smartDiff ? fileFindingLines(smartDiff) : null,
    showFindings: showComments,
    pending: action.isPending,
    onAction: (findingId, act) => action.mutate({ findingId, action: act, prId: prId ?? undefined }),
    repoFullName,
    headSha,
  };

  return (
    <section>
      <DiffToolbar
        filesCount={filesCount}
        order={order}
        onOrderChange={(o) => {
          onTargetDismiss?.();
          onOrderChange?.(o);
        }}
        summary={diffSummary(files)}
        reviewRan={reviewRan}
        toggle={
          toggleCount > 0
            ? {
                shown: showComments,
                count: toggleCount,
                onToggle: () => {
                  onTargetDismiss?.();
                  setShowComments((v) => !v);
                },
              }
            : null
        }
      />
      <DiffViewer
        files={files}
        commenting={commenting}
        groups={groups}
        findings={findingsApi}
        reviewRan={reviewRan}
        target={target}
        onTargetDismiss={onTargetDismiss}
      />
    </section>
  );
}
