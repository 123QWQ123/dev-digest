import { Octokit } from 'octokit';
import { unzipSync } from 'fflate';
import type {
  GitHubClient,
  RepoRef,
  PrMeta,
  PrDetail,
  PrStatus,
  GitHubReviewPayload,
  CreateReviewCommentInput,
  PrReviewComment,
  OpenPrPayload,
  CommitFilesPayload,
  IssueMeta,
  PathPullRef,
  WorkflowRunMeta,
} from '@devdigest/shared';
import { TimeoutError, isTransient, withRetry, withTimeout } from '../../platform/resilience.js';
import { buildPathHistoryQuery, parsePathHistory } from './path-history.js';
import { parseIssueRefs } from '../../modules/intent/domain/refs.js';

const TIMEOUT = 30_000;
/** Overall deadline of one getPullRequest (all pages + retries); generous for a healthy 3 000-file PR. */
const PR_FETCH_DEADLINE_MS = 180_000;
const PAGE_SIZE = 100;
/** Safety stop; GitHub caps PR files at 3 000 (30 pages). */
const MAX_PAGES = 100;

function mapStatus(state: string, merged: boolean | undefined): PrStatus {
  if (merged) return 'merged';
  if (state === 'closed') return 'closed';
  return 'open';
}

/**
 * GitHubClient over Octokit REST — thin. PAT auth (fine-grained).
 * Reads PR list/detail/files/commits/issue; posts reviews; opens PRs.
 */
export class OctokitGitHubClient implements GitHubClient {
  private octokit: Octokit;

  constructor(token: string) {
    this.octokit = new Octokit({ auth: token });
  }

  async listPullRequests(repo: RepoRef): Promise<PrMeta[]> {
    return withRetry(() =>
      withTimeout(
        (async () => {
          // Fetch open + recently merged/closed (most-recently-updated first) so
          // the list shows which PRs are merged vs still open — not just open.
          const res = await this.octokit.rest.pulls.list({
            owner: repo.owner,
            repo: repo.name,
            state: 'all',
            sort: 'updated',
            direction: 'desc',
            per_page: 50,
          });
          return res.data.map((pr) => ({
            number: pr.number,
            title: pr.title,
            author: pr.user?.login ?? 'unknown',
            branch: pr.head.ref,
            base: pr.base.ref,
            head_sha: pr.head.sha,
            additions: 0,
            deletions: 0,
            files_count: 0, // not present on the list payload; populated by getPullRequest
            status: mapStatus(pr.state, Boolean(pr.merged_at)) as PrStatus,
            opened_at: pr.created_at,
            updated_at: pr.updated_at,
          }));
        })(),
        TIMEOUT,
      ),
    );
  }

  async getPullRequestStats(
    repo: RepoRef,
    n: number,
  ): Promise<Pick<PrDetail, 'additions' | 'deletions' | 'files_count'>> {
    return withRetry(() =>
      withTimeout(
        (async () => {
          const { data: pr } = await this.octokit.rest.pulls.get({ owner: repo.owner, repo: repo.name, pull_number: n });
          return { additions: pr.additions, deletions: pr.deletions, files_count: pr.changed_files };
        })(),
        TIMEOUT,
      ),
    );
  }

  /**
   * One request with its own deadline and retry. A timed-out attempt is aborted
   * (signal reaches the HTTP request) so it never keeps fetching after being given up.
   * The overall signal aborts the in-flight attempt and stops any further retry.
   */
  private async request<T>(call: (signal: AbortSignal) => Promise<T>, overall: AbortSignal): Promise<T> {
    const expired = () => new TimeoutError(PR_FETCH_DEADLINE_MS);
    return withRetry(
      async () => {
        if (overall.aborted) throw expired();
        const ctrl = new AbortController();
        const onOverall = () => ctrl.abort();
        overall.addEventListener('abort', onOverall, { once: true });
        try {
          return await withTimeout(call(ctrl.signal), TIMEOUT);
        } catch (err) {
          ctrl.abort();
          throw overall.aborted ? expired() : err;
        } finally {
          overall.removeEventListener('abort', onOverall);
        }
      },
      { isRetryable: (err) => !overall.aborted && isTransient(err) },
    );
  }

  /** Page-by-page listing: the deadline and retry apply per page, not to the whole listing. */
  private async listAllPages<T>(
    fetchPage: (page: number, signal: AbortSignal) => Promise<T[]>,
    overall: AbortSignal,
  ): Promise<T[]> {
    const all: T[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const items = await this.request((signal) => fetchPage(page, signal), overall);
      all.push(...items);
      if (items.length < PAGE_SIZE) break;
    }
    return all;
  }

  async getPullRequest(repo: RepoRef, n: number): Promise<PrDetail> {
    const overallCtrl = new AbortController();
    const timer = setTimeout(() => overallCtrl.abort(), PR_FETCH_DEADLINE_MS);
    try {
      return await this.fetchPullRequest(repo, n, overallCtrl.signal);
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchPullRequest(repo: RepoRef, n: number, overall: AbortSignal): Promise<PrDetail> {
    const base = { owner: repo.owner, repo: repo.name, pull_number: n };
    const { data: pr } = await this.request(
      (signal) => this.octokit.rest.pulls.get({ ...base, request: { signal } }),
      overall,
    );
    // Paginated: a PR can change far more than 100 files (GitHub caps the list at 3 000).
    const files = await this.listAllPages(
      async (page, signal) =>
        (await this.octokit.rest.pulls.listFiles({ ...base, per_page: PAGE_SIZE, page, request: { signal } })).data,
      overall,
    );
    const commits = await this.listAllPages(
      async (page, signal) =>
        (await this.octokit.rest.pulls.listCommits({ ...base, per_page: PAGE_SIZE, page, request: { signal } })).data,
      overall,
    );
    const linkedIssue = await this.resolveLinkedIssue(repo, pr.body ?? '');
    return {
      number: pr.number,
      title: pr.title,
      author: pr.user?.login ?? 'unknown',
      branch: pr.head.ref,
      base: pr.base.ref,
      head_sha: pr.head.sha,
      additions: pr.additions,
      deletions: pr.deletions,
      files_count: pr.changed_files,
      status: mapStatus(pr.state, Boolean(pr.merged_at)) as PrStatus,
      opened_at: pr.created_at,
      updated_at: pr.updated_at,
      body: pr.body,
      files: files.map((f) => ({
        path: f.filename,
        additions: f.additions,
        deletions: f.deletions,
        patch: f.patch,
      })),
      commits: commits.map((c) => ({
        sha: c.sha,
        message: c.commit.message,
        author: c.commit.author?.name ?? c.author?.login ?? 'unknown',
        committed_at: c.commit.author?.date,
      })),
      linked_issue: linkedIssue,
    };
  }

  /** Linked issue: the first `closes|fixes|resolves #N`, else the first bare `#N`. */
  private async resolveLinkedIssue(repo: RepoRef, body: string): Promise<IssueMeta | undefined> {
    const refs = parseIssueRefs(body);
    const n = refs.strong[0] ?? refs.weak;
    if (n == null) return undefined;
    try {
      return await this.getIssue(repo, n);
    } catch {
      return undefined;
    }
  }

  async postReview(
    repo: RepoRef,
    n: number,
    review: GitHubReviewPayload,
  ): Promise<{ id: string }> {
    return withRetry(() =>
      withTimeout(
        (async () => {
          const res = await this.octokit.rest.pulls.createReview({
            owner: repo.owner,
            repo: repo.name,
            pull_number: n,
            body: review.body,
            event: review.event,
            comments: review.comments?.map((c) => ({
              path: c.path,
              line: c.line,
              body: c.body,
            })),
          });
          return { id: String(res.data.id) };
        })(),
        TIMEOUT,
      ),
    );
  }

  /** Shape an Octokit review-comment payload into our DTO. */
  private mapReviewComment(c: {
    id: number;
    path: string;
    line?: number | null;
    original_line?: number | null;
    side?: string | null;
    body: string;
    user: { login: string } | null;
    created_at: string;
    html_url: string;
    in_reply_to_id?: number;
  }): PrReviewComment {
    return {
      id: c.id,
      path: c.path,
      line: c.line ?? null,
      original_line: c.original_line ?? null,
      side: c.side === 'LEFT' ? 'LEFT' : 'RIGHT',
      body: c.body,
      user: c.user?.login ?? 'unknown',
      created_at: c.created_at,
      html_url: c.html_url,
      in_reply_to_id: c.in_reply_to_id ?? null,
      // GitHub drops `line` when the comment can no longer be placed on the diff.
      is_outdated: c.line == null,
    };
  }

  async listReviewComments(repo: RepoRef, n: number): Promise<PrReviewComment[]> {
    return withRetry(() =>
      withTimeout(
        (async () => {
          const res = await this.octokit.rest.pulls.listReviewComments({
            owner: repo.owner,
            repo: repo.name,
            pull_number: n,
            per_page: 100,
          });
          return res.data.map((c) => this.mapReviewComment(c));
        })(),
        TIMEOUT,
      ),
    );
  }

  async createReviewComment(
    repo: RepoRef,
    n: number,
    input: CreateReviewCommentInput,
  ): Promise<PrReviewComment> {
    return withRetry(() =>
      withTimeout(
        (async () => {
          if (input.inReplyTo != null) {
            const res = await this.octokit.rest.pulls.createReplyForReviewComment({
              owner: repo.owner,
              repo: repo.name,
              pull_number: n,
              comment_id: input.inReplyTo,
              body: input.body,
            });
            return this.mapReviewComment(res.data);
          }
          const res = await this.octokit.rest.pulls.createReviewComment({
            owner: repo.owner,
            repo: repo.name,
            pull_number: n,
            commit_id: input.commitId,
            path: input.path,
            line: input.line,
            side: input.side ?? 'RIGHT',
            body: input.body,
          });
          return this.mapReviewComment(res.data);
        })(),
        TIMEOUT,
      ),
    );
  }

  async openPullRequest(repo: RepoRef, payload: OpenPrPayload): Promise<{ url: string }> {
    return withRetry(() =>
      withTimeout(
        (async () => {
          const res = await this.octokit.rest.pulls.create({
            owner: repo.owner,
            repo: repo.name,
            title: payload.title,
            head: payload.head,
            base: payload.base,
            body: payload.body,
          });
          return { url: res.data.html_url };
        })(),
        TIMEOUT,
      ),
    );
  }

  async commitFiles(
    repo: RepoRef,
    payload: CommitFilesPayload,
  ): Promise<{ branch: string }> {
    return withRetry(() =>
      withTimeout(
        (async () => {
          const owner = repo.owner;
          const name = repo.name;
          const g = this.octokit.rest.git;

          // Parent commit: the existing branch only when the caller stacks on it (open PR);
          // otherwise the base, so a stale branch left after a squash merge is not reused.
          let branchSha: string | null = null;
          try {
            const ref = await g.getRef({ owner, repo: name, ref: `heads/${payload.branch}` });
            branchSha = ref.data.object.sha;
          } catch {
            branchSha = null;
          }
          const branchExists = branchSha !== null;
          let parentSha: string;
          if (payload.stackOnBranch && branchSha !== null) {
            parentSha = branchSha;
          } else {
            const baseRef = await g.getRef({ owner, repo: name, ref: `heads/${payload.base}` });
            parentSha = baseRef.data.object.sha;
          }

          // New tree layered on the parent's tree (so unrelated files are kept).
          const parentCommit = await g.getCommit({ owner, repo: name, commit_sha: parentSha });
          const tree = await g.createTree({
            owner,
            repo: name,
            base_tree: parentCommit.data.tree.sha,
            tree: payload.files.map((f) => ({
              path: f.path,
              mode: '100644',
              type: 'blob',
              content: f.contents,
            })),
          });

          const commit = await g.createCommit({
            owner,
            repo: name,
            message: payload.message,
            tree: tree.data.sha,
            parents: [parentSha],
          });

          if (branchExists) {
            await g.updateRef({
              owner,
              repo: name,
              ref: `heads/${payload.branch}`,
              sha: commit.data.sha,
              force: true,
            });
          } else {
            await g.createRef({
              owner,
              repo: name,
              ref: `refs/heads/${payload.branch}`,
              sha: commit.data.sha,
            });
          }
          return { branch: payload.branch };
        })(),
        TIMEOUT,
      ),
    );
  }

  async findOpenPr(repo: RepoRef, branch: string): Promise<{ url: string } | null> {
    return withRetry(() =>
      withTimeout(
        (async () => {
          const res = await this.octokit.rest.pulls.list({
            owner: repo.owner,
            repo: repo.name,
            state: 'open',
            head: `${repo.owner}:${branch}`,
            per_page: 1,
          });
          const pr = res.data[0];
          return pr ? { url: pr.html_url } : null;
        })(),
        TIMEOUT,
      ),
    );
  }

  async getRepositoryId(repo: RepoRef): Promise<number> {
    const res = await withRetry(() =>
      withTimeout(this.octokit.rest.repos.get({ owner: repo.owner, repo: repo.name }), TIMEOUT),
    );
    return res.data.id;
  }

  async listCompletedWorkflowRuns(
    repo: RepoRef,
    workflowFile: string,
    limit: number,
  ): Promise<WorkflowRunMeta[]> {
    const res = await withRetry(() =>
      withTimeout(
        this.octokit.rest.actions.listWorkflowRuns({
          owner: repo.owner,
          repo: repo.name,
          workflow_id: workflowFile,
          status: 'completed',
          event: 'pull_request',
          per_page: Math.min(Math.max(limit, 1), 100),
        }),
        TIMEOUT,
      ),
    );
    return res.data.workflow_runs.map((r) => ({
      id: r.id,
      headSha: r.head_sha,
      repositoryId: r.repository.id,
      prNumber: r.pull_requests?.[0]?.number ?? null,
      conclusion: r.conclusion,
      htmlUrl: r.html_url,
      createdAt: r.created_at,
    }));
  }

  async readRunArtifactFile(
    repo: RepoRef,
    runId: number,
    artifactName: string,
    fileName: string,
    maxBytes: number,
  ): Promise<string | null> {
    try {
      const list = await withRetry(() =>
        withTimeout(
          this.octokit.rest.actions.listWorkflowRunArtifacts({
            owner: repo.owner,
            repo: repo.name,
            run_id: runId,
            name: artifactName,
          }),
          TIMEOUT,
        ),
      );
      const artifact = list.data.artifacts.find((a) => !a.expired);
      if (!artifact || artifact.size_in_bytes > maxBytes) return null;
      const dl = await withRetry(() =>
        withTimeout(
          this.octokit.rest.actions.downloadArtifact({
            owner: repo.owner,
            repo: repo.name,
            artifact_id: artifact.id,
            archive_format: 'zip',
          }),
          TIMEOUT,
        ),
      );
      // Zip-bomb defence: the filter runs BEFORE an entry is inflated. Only the result
      // file is inflated, and only when its declared size fits maxBytes; every other
      // entry is never decompressed.
      let tooBig = false;
      const files = unzipSync(new Uint8Array(dl.data as ArrayBuffer), {
        filter: (f) => {
          if (f.name !== fileName) return false;
          if (f.originalSize > maxBytes) {
            tooBig = true;
            return false;
          }
          return true;
        },
      });
      const entry = files[fileName];
      if (tooBig || !entry || entry.length > maxBytes) return null;
      // Fatal decoder: invalid UTF-8 throws and is treated as "no artifact".
      return new TextDecoder('utf-8', { fatal: true }).decode(entry);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 404 || status === 410 || e instanceof TypeError) return null;
      // Re-throw without the redirect URL / headers an Octokit error may carry.
      throw Object.assign(new Error('readRunArtifactFile failed'), { status });
    }
  }

  async getIssue(repo: RepoRef, n: number): Promise<IssueMeta> {
    const res = await withRetry(() =>
      withTimeout(
        this.octokit.rest.issues.get({ owner: repo.owner, repo: repo.name, issue_number: n }),
        TIMEOUT,
      ),
    );
    return {
      number: res.data.number,
      title: res.data.title,
      body: res.data.body,
      state: res.data.state,
    };
  }

  async currentLogin(): Promise<string> {
    const res = await withRetry(() =>
      withTimeout(this.octokit.rest.users.getAuthenticated(), TIMEOUT),
    );
    return res.data.login;
  }

  async listPullsTouchingPaths(
    repo: RepoRef,
    paths: string[],
    perPath: number,
  ): Promise<{ path: string; pulls: PathPullRef[] }[]> {
    if (paths.length === 0) return [];
    const { query, variables } = buildPathHistoryQuery(repo, paths, perPath);
    const data = await withRetry(() =>
      withTimeout(this.octokit.graphql<unknown>(query, variables), TIMEOUT),
    );
    return parsePathHistory(data, paths);
  }
}
