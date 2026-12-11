import { posix } from 'node:path';
import {
  CONTEXT_FILE_MAX_BYTES,
  type ContextAttachment,
  type ContextAttachmentSet,
  type ContextOwnerKind,
  type ContextReindexResponse,
  type ContextSyncState,
  type ProjectContextEntry,
  type SpecFile,
} from '@devdigest/shared';
import { AppError, NotFoundError } from '../../platform/errors.js';
import { BRIEF_DOCS_MAX_CHARS, REINDEX_THROTTLE_MS } from './constants.js';
import { decideReindex, toEntries, docTypeFor, isContextDoc, resolveEffective, sumTokens, type OwnerDocs } from './domain.js';
import { EMPTY_RUN_CONTEXT, groupAttachedTo, pathsOf, skillsWithPaths, type RunContextResult } from './helpers.js';
import type { ContextRepository, OwnerInfo, RepoRow } from './repository.js';
import type { ProjectDocsSource } from './ports.js';

/** Tokens are cached per (repo, path, size, mtime) so a repeat list call never re-reads unchanged files. */
const MAX_CACHE_ENTRIES = 20_000;
const READ_CONCURRENCY = 16;

export interface ContextLogger {
  info: (obj: object, msg: string) => void;
  warn: (obj: object, msg: string) => void;
}

/** Reindex wiring. `starts` / `pending` are per service instance (one per app), never module-level. */
export interface ReindexDeps {
  /** Job kind of the repo-intel resync job (what `POST /repos/:id/resync` enqueues). */
  jobKind: string;
  enqueue: (workspaceId: string, repoId: string) => Promise<{ id: string; done: Promise<void>; joined?: boolean }>;
  now: () => number;
  /** When this instance last started a reindex, per repo (ms). */
  starts: Map<string, number>;
  /** Decisions in flight, so concurrent calls for one repo start a single job. */
  pending: Map<string, Promise<ContextReindexResponse>>;
}

export interface ContextDeps {
  /** Folder names whose markdown files are project documents. */
  roots: readonly string[];
  docs: ProjectDocsSource;
  tokenizer: { count(text: string): number };
  /** Skills that reach the agent's prompt (link enabled AND skill enabled), in order. */
  effectiveSkills: (agentId: string) => Promise<{ id: string; name: string }[]>;
  /** Ids of the workspace's enabled agents. */
  enabledAgentIds: (workspaceId: string) => Promise<string[]>;
  /** `null` = the file is unreadable (> 2 MB, not UTF-8, binary). */
  tokenCache: Map<string, number | null>;
  reindex: ReindexDeps;
  log: ContextLogger;
}

interface ListedDoc {
  path: string;
  size: number;
  tokens: number;
  /** False when `docs.read` returns null: still listed (tokens 0) but `missing` at run time. */
  readable: boolean;
  type: NonNullable<ReturnType<typeof docTypeFor>>;
}

/** A skill passed by the review executor (already filtered to the effective ones). */
export interface RunSkillRef {
  id: string;
  name: string;
}

export class ContextService {
  constructor(
    private deps: ContextDeps,
    private repo: ContextRepository,
  ) {}

  // ---- listing -------------------------------------------------------------

  async list(workspaceId: string, repoId: string): Promise<SpecFile[]> {
    const repo = await this.requireRepo(workspaceId, repoId);
    const [docs, attached] = await Promise.all([
      this.listDocs(repo),
      this.repo.attachedTo(workspaceId, repoId).then(groupAttachedTo),
    ]);
    return docs.map((d) => ({
      path: d.path,
      size: d.size,
      tokens: d.tokens,
      type: d.type,
      attached_to: attached.get(d.path) ?? [],
    }));
  }

  async file(workspaceId: string, repoId: string, path: string): Promise<SpecFile> {
    const repo = await this.requireRepo(workspaceId, repoId);
    const root = repo.clonePath as string;
    const { type, info } = await this.requireDoc(root, path);
    const content = await this.deps.docs.read(root, path);
    if (content === null) {
      throw new AppError('file_unreadable', 'The document cannot be read (too large or not UTF-8 text)', 422);
    }
    return { path, size: info.size, tokens: this.deps.tokenizer.count(content), type, content };
  }

  /**
   * Edit-in-place (SPEC-05 rev 3): replace the text of an existing listed document in the local clone.
   * No git commit/push and no LLM call; a later resync (`reset --hard`) discards the change.
   */
  async saveFile(workspaceId: string, repoId: string, path: string, content: string): Promise<SpecFile> {
    const repo = await this.requireRepo(workspaceId, repoId);
    const root = repo.clonePath as string;
    const { type } = await this.requireDoc(root, path);
    const bytes = Buffer.byteLength(content, 'utf8');
    if (bytes > CONTEXT_FILE_MAX_BYTES || content.includes('\0')) {
      throw new AppError('invalid_content', 'The text is too large or contains a NUL byte', 400);
    }
    if (!(await this.deps.docs.write(root, path, content))) {
      throw new AppError('file_unwritable', 'The document could not be saved to the clone', 422);
    }
    this.deps.log.info({ repoId, path, bytes }, 'context file saved');
    return { path, size: bytes, tokens: this.deps.tokenizer.count(content), type, content };
  }

  /** One path, no clone walk: same rules as the listing (context root, regular file, no symlink). */
  private async requireDoc(root: string, path: string) {
    // Only normalized paths (no `.`/`..`/empty segments, no backslash or leading `/`) can be in the listing.
    const normalized = !path.includes('\\') && !path.startsWith('/') && posix.normalize(path) === path;
    const type = normalized && isContextDoc(path, this.deps.roots) ? docTypeFor(path, this.deps.roots) : null;
    const info = type ? await this.deps.docs.statMarkdown(root, path) : null;
    if (!type || !info) throw new AppError('invalid_path', 'The path is not a project document of this repo', 400);
    return { type, info };
  }

  // ---- resync (reindex) ----------------------------------------------------

  /**
   * Start the repo-intel resync job, or join one already queued/running (any route).
   * A start inside the throttle window of the previous one answers 429 (AC-17, AC-23).
   */
  async reindex(workspaceId: string, repoId: string): Promise<ContextReindexResponse> {
    const repo = await this.requireRepo(workspaceId, repoId);
    const { pending } = this.deps.reindex;
    const inFlight = pending.get(repoId);
    if (inFlight) {
      const res = await inFlight;
      this.deps.log.info({ repoId, outcome: 'joined', jobId: res.job_id }, 'context reindex');
      return { job_id: res.job_id, joined: true };
    }
    const decision = this.decideAndStart(workspaceId, repo);
    pending.set(repoId, decision);
    try {
      return await decision;
    } finally {
      pending.delete(repoId);
    }
  }

  async syncState(workspaceId: string, repoId: string): Promise<ContextSyncState> {
    const repo = await this.repo.findRepo(workspaceId, repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    const [last, job] = await Promise.all([
      this.repo.lastSync(workspaceId, repoId),
      this.repo.latestJob(workspaceId, repoId, this.deps.reindex.jobKind),
    ]);
    return {
      last_synced_at: last?.at.toISOString() ?? null,
      last_synced_sha: last?.sha ?? null,
      // Status and time only: `jobs.error` may hold git output and never leaves the server.
      job: job ? { id: job.id, status: job.status, finished_at: job.finishedAt?.toISOString() ?? null } : null,
    };
  }

  private async decideAndStart(workspaceId: string, repo: RepoRow): Promise<ContextReindexResponse> {
    const { reindex: r, log } = this.deps;
    const repoId = repo.id;
    try {
      const active = await this.repo.activeJob(workspaceId, repoId, r.jobKind);
      const decision = decideReindex({
        activeJobId: active?.id ?? null,
        lastStartMs: r.starts.get(repoId) ?? null,
        nowMs: r.now(),
        windowMs: REINDEX_THROTTLE_MS,
      });
      if (decision.kind === 'join') {
        log.info({ repoId, outcome: 'joined', jobId: decision.jobId }, 'context reindex');
        return { job_id: decision.jobId, joined: true };
      }
      if (decision.kind === 'throttled') {
        log.info({ repoId, outcome: 'throttled' }, 'context reindex');
        throw new AppError('reindex_throttled', 'The documents were synced moments ago', 429, {
          retry_after_s: decision.retryAfterS,
        });
      }
      const startedMs = r.now();
      r.starts.set(repoId, startedMs);
      let job: { id: string; done: Promise<void>; joined?: boolean };
      try {
        job = await r.enqueue(workspaceId, repoId);
      } catch {
        r.starts.delete(repoId);
        throw new AppError('reindex_unavailable', 'The resync could not be started', 503);
      }
      if (job.joined) {
        // A repo-intel resync claimed the slot between the lookup and the enqueue: no start happened.
        r.starts.delete(repoId);
        log.info({ repoId, outcome: 'joined', jobId: job.id }, 'context reindex');
        return { job_id: job.id, joined: true };
      }
      log.info({ repoId, outcome: 'started', jobId: job.id }, 'context reindex');
      // Fire-and-forget: every branch of this chain ends in a handler (a rejected job is on its row).
      job.done
        .then(async () => {
          const after = await this.countDocs(repo);
          log.info({ repoId, jobId: job.id, durationMs: r.now() - startedMs, docsAfter: after }, 'context reindex finished');
        })
        .catch((err: unknown) => {
          // A failed start does not count against the throttle window (only if it is still this start's).
          if (r.starts.get(repoId) === startedMs) r.starts.delete(repoId);
          log.warn({ repoId, jobId: job.id, err: err instanceof Error ? err.message : String(err) }, 'context reindex job failed');
        });
      return { job_id: job.id, joined: false };
    } catch (err) {
      if (!(err instanceof AppError) || err.statusCode >= 500) log.info({ repoId, outcome: 'error' }, 'context reindex');
      throw err;
    }
  }

  /** Number of context docs in the clone (no token reads); null when the clone cannot be walked. */
  private async countDocs(repo: RepoRow): Promise<number | null> {
    try {
      const files = await this.deps.docs.listMarkdown(repo.clonePath as string);
      return files.filter((f) => isContextDoc(f.path, this.deps.roots)).length;
    } catch {
      return null;
    }
  }

  // ---- attachments ---------------------------------------------------------

  async getAttachments(
    workspaceId: string,
    repoId: string,
    kind: ContextOwnerKind,
    ownerId: string,
  ): Promise<ContextAttachmentSet> {
    const repo = await this.requireRepo(workspaceId, repoId);
    const owner = await this.requireOwner(workspaceId, kind, ownerId);
    return this.buildSet(workspaceId, repo, owner, await this.listDocs(repo), await this.repo.listAttachments(workspaceId, repoId, owner));
  }

  async setAttachments(
    workspaceId: string,
    repoId: string,
    kind: ContextOwnerKind,
    ownerId: string,
    paths: string[],
  ): Promise<ContextAttachmentSet> {
    const repo = await this.requireRepo(workspaceId, repoId);
    const owner = await this.requireOwner(workspaceId, kind, ownerId);
    if (new Set(paths).size !== paths.length) {
      throw new AppError('invalid_path', 'Duplicate paths in the attachment list', 400);
    }
    const docs = await this.listDocs(repo);
    const listed = new Set(docs.map((d) => d.path));
    const already = new Set(await this.repo.listAttachments(workspaceId, repoId, owner));
    const bad = paths.find((p) => !listed.has(p) && !already.has(p));
    if (bad !== undefined) {
      throw new AppError('invalid_path', 'A path is not a project document of this repo', 400, { path: bad });
    }
    await this.repo.replaceAttachments(workspaceId, repoId, owner, paths);
    // Built from the paths this request saved, not re-read: a concurrent PUT must not leak into the response.
    return this.buildSet(workspaceId, repo, owner, docs, paths);
  }

  // ---- run-time resolution -------------------------------------------------

  /**
   * Documents to inject into a review run. Reads only the attached paths (no full walk), re-checks
   * each path against the roots and counts tokens; no token cap (SPEC-01 rev 6). Never throws:
   * any failure yields an empty result with `error` set so the run continues without context.
   */
  async resolveForRun(
    workspaceId: string,
    repoId: string,
    agentId: string,
    skills: readonly RunSkillRef[],
  ): Promise<RunContextResult> {
    try {
      const [agent, repo] = await Promise.all([
        this.repo.ownerInWorkspace(workspaceId, 'agent', agentId),
        this.repo.findRepo(workspaceId, repoId),
      ]);
      if (!agent || !repo) return EMPTY_RUN_CONTEXT;
      const rows = await this.repo.attachmentsForOwners(
        workspaceId,
        repoId,
        agentId,
        skills.map((s) => s.id),
      );
      const effective = resolveEffective(
        { name: agent.name, paths: pathsOf(rows, { agentId }) },
        skillsWithPaths(skills, rows),
      );
      if (effective.length === 0) return EMPTY_RUN_CONTEXT;

      // Same bounded concurrency as listDocs: a run may attach hundreds of docs.
      const loaded: { path: string; source: (typeof effective)[number]['source']; content: string | null; tokens: number }[] = [];
      for (let i = 0; i < effective.length; i += READ_CONCURRENCY) {
        const batch = await Promise.all(
          effective.slice(i, i + READ_CONCURRENCY).map(async (d) => {
            const content =
              repo.clonePath && isContextDoc(d.path, this.deps.roots)
                ? await this.deps.docs.read(repo.clonePath, d.path)
                : null;
            return { ...d, content, tokens: content === null ? 0 : this.deps.tokenizer.count(content) };
          }),
        );
        loaded.push(...batch);
      }
      const entries = toEntries(
        loaded.map((d) => ({ path: d.path, source: d.source, tokens: d.tokens, missing: d.content === null })),
      );
      const included = entries.flatMap((e, i) => {
        const content = loaded[i]!.content;
        return e.status === 'included' && content !== null
          ? [{ path: e.path, content, type: docTypeFor(e.path, this.deps.roots) ?? 'docs' }]
          : [];
      });
      return { included, entries, totalTokens: entries.reduce((n, e) => (e.status === 'included' ? n + e.tokens : n), 0) };
    } catch (err) {
      this.deps.log.warn({ err }, 'project context resolution failed');
      return { ...EMPTY_RUN_CONTEXT, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * Documents for a PR brief: attachments of every enabled agent and of each one's effective skills,
   * deduped, in path order. The brief caps the documents itself (BRIEF_DOCS_MAX_CHARS). Reads are batched
   * to bound memory. Never throws: any failure yields `[]` so the brief is generated without documents.
   */
  async resolveForBrief(workspaceId: string, repoId: string): Promise<{ path: string; text: string }[]> {
    try {
      const repo = await this.repo.findRepo(workspaceId, repoId);
      if (!repo?.clonePath) return [];
      const root = repo.clonePath;
      const agentIds = await this.deps.enabledAgentIds(workspaceId);
      const skillIds = [
        ...new Set((await Promise.all(agentIds.map((id) => this.deps.effectiveSkills(id)))).flat().map((s) => s.id)),
      ];
      const paths = (await this.repo.attachedPathsForOwners(workspaceId, repoId, agentIds, skillIds))
        .filter((p) => isContextDoc(p, this.deps.roots))
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      const out: { path: string; text: string }[] = [];
      let chars = 0;
      for (let i = 0; i < paths.length && chars < BRIEF_DOCS_MAX_CHARS; i += READ_CONCURRENCY) {
        const batch = await Promise.all(
          paths.slice(i, i + READ_CONCURRENCY).map(async (path) => ({ path, text: await this.deps.docs.read(root, path) })),
        );
        for (const d of batch) {
          if (d.text === null) continue;
          const remaining = BRIEF_DOCS_MAX_CHARS - chars;
          if (remaining <= 0) break;
          // The doc that crosses the cap is cut to the remaining budget: the total never exceeds it.
          const text = d.text.length > remaining ? d.text.slice(0, remaining) : d.text;
          out.push({ path: d.path, text });
          chars += text.length;
        }
      }
      return out;
    } catch (err) {
      this.deps.log.warn({ err }, 'brief documents resolution failed');
      return [];
    }
  }

  // ---- internals -----------------------------------------------------------

  private async requireRepo(workspaceId: string, repoId: string): Promise<RepoRow> {
    const repo = await this.repo.findRepo(workspaceId, repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    if (!repo.clonePath) {
      throw new AppError('repo_not_cloned', 'The repo is not cloned yet — wait for the clone to finish', 422);
    }
    return repo;
  }

  private async requireOwner(workspaceId: string, kind: ContextOwnerKind, ownerId: string): Promise<OwnerInfo> {
    const owner = await this.repo.ownerInWorkspace(workspaceId, kind, ownerId);
    if (!owner) throw new NotFoundError(kind === 'agent' ? 'Agent not found' : 'Skill not found');
    return owner;
  }

  /** Walk the clone, keep the context docs, count tokens (cached), sorted by path. */
  private async listDocs(repo: RepoRow): Promise<ListedDoc[]> {
    const root = repo.clonePath as string;
    let files: Awaited<ReturnType<ProjectDocsSource['listMarkdown']>>;
    try {
      files = await this.deps.docs.listMarkdown(root);
    } catch {
      throw new AppError('clone_unreadable', 'The repo clone cannot be read — re-sync the repo', 422);
    }
    const kept = files.filter((f) => isContextDoc(f.path, this.deps.roots));
    const out: ListedDoc[] = [];
    for (let i = 0; i < kept.length; i += READ_CONCURRENCY) {
      const batch = kept.slice(i, i + READ_CONCURRENCY);
      const counted = await Promise.all(batch.map((f) => this.tokensFor(repo, root, f)));
      batch.forEach((f, j) => {
        const type = docTypeFor(f.path, this.deps.roots);
        const tokens = counted[j] ?? null;
        if (type) out.push({ path: f.path, size: f.size, tokens: tokens ?? 0, readable: tokens !== null, type });
      });
    }
    return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }

  private async tokensFor(
    repo: RepoRow,
    root: string,
    f: { path: string; size: number; mtimeMs: number },
  ): Promise<number | null> {
    const key = `${repo.id}:${f.path}:${f.size}:${f.mtimeMs}`;
    const hit = this.deps.tokenCache.get(key);
    if (hit !== undefined) {
      // LRU: a hit moves the entry to the newest position of the Map's insertion order.
      this.deps.tokenCache.delete(key);
      this.deps.tokenCache.set(key, hit);
      return hit;
    }
    const content = await this.deps.docs.read(root, f.path);
    const tokens = content === null ? null : this.deps.tokenizer.count(content);
    while (this.deps.tokenCache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this.deps.tokenCache.keys().next();
      if (oldest.done) break;
      this.deps.tokenCache.delete(oldest.value);
    }
    this.deps.tokenCache.set(key, tokens);
    return tokens;
  }

  private async buildSet(
    workspaceId: string,
    repo: RepoRow,
    owner: OwnerInfo,
    docs: readonly ListedDoc[],
    ownPaths: readonly string[],
  ): Promise<ContextAttachmentSet> {
    const byPath = new Map(docs.map((d) => [d.path, d]));
    const items: ContextAttachment[] = ownPaths.map((path) => {
      const d = byPath.get(path);
      return { path, tokens: d?.tokens ?? 0, missing: !d?.readable, type: d?.type ?? null };
    });

    let effectiveDocs: ReturnType<typeof resolveEffective>;
    if (owner.kind === 'agent') {
      const skills = await this.deps.effectiveSkills(owner.id);
      const rows = await this.repo.attachmentsForOwners(workspaceId, repo.id, owner.id, skills.map((s) => s.id));
      effectiveDocs = resolveEffective({ name: owner.name, paths: ownPaths }, skillsWithPaths(skills, rows));
    } else {
      const own: OwnerDocs = { name: owner.name, paths: ownPaths };
      effectiveDocs = resolveEffective(null, [own]);
    }
    const effective: ProjectContextEntry[] = toEntries(
      effectiveDocs.map((d) => {
        const doc = byPath.get(d.path);
        return { ...d, tokens: doc?.tokens ?? 0, missing: !doc?.readable };
      }),
    );

    return {
      repo_id: repo.id,
      owner: { kind: owner.kind, id: owner.id, name: owner.name },
      items,
      total_tokens: sumTokens(items),
      effective,
    };
  }
}
