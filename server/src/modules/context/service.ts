import { posix } from 'node:path';
import type {
  ContextAttachment,
  ContextAttachmentSet,
  ContextOwnerKind,
  ProjectContextEntry,
  SpecFile,
} from '@devdigest/shared';
import { AppError, NotFoundError } from '../../platform/errors.js';
import { applyBudget, docTypeFor, isContextDoc, resolveEffective, sumTokens, type OwnerDocs } from './domain.js';
import { EMPTY_RUN_CONTEXT, groupAttachedTo, pathsOf, skillsWithPaths, type RunContextResult } from './helpers.js';
import type { ContextRepository, OwnerInfo, RepoRow } from './repository.js';
import type { ProjectDocsSource } from './ports.js';

/** Tokens are cached per (repo, path, size, mtime) so a repeat list call never re-reads unchanged files. */
const MAX_CACHE_ENTRIES = 20_000;
const READ_CONCURRENCY = 16;

export interface ContextLogger {
  warn: (obj: object, msg: string) => void;
}

export interface ContextDeps {
  /** Folder names whose markdown files are project documents. */
  roots: readonly string[];
  docs: ProjectDocsSource;
  tokenizer: { count(text: string): number };
  /** Workspace token budget (default applied by the reader). */
  readBudget: (workspaceId: string) => Promise<number>;
  /** Skills that reach the agent's prompt (link enabled AND skill enabled), in order. */
  effectiveSkills: (agentId: string) => Promise<{ id: string; name: string }[]>;
  /** Ids of the workspace's enabled agents. */
  enabledAgentIds: (workspaceId: string) => Promise<string[]>;
  /** `null` = the file is unreadable (> 2 MB, not UTF-8, binary). */
  tokenCache: Map<string, number | null>;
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
    // One path, no clone walk: same rules as the listing (context root, regular file, no symlink).
    // Only normalized paths (no `.`/`..`/empty segments, no backslash or leading `/`) can be in the listing.
    const normalized = !path.includes('\\') && !path.startsWith('/') && posix.normalize(path) === path;
    const type = normalized && isContextDoc(path, this.deps.roots) ? docTypeFor(path, this.deps.roots) : null;
    const info = type ? await this.deps.docs.statMarkdown(root, path) : null;
    if (!type || !info) throw new AppError('invalid_path', 'The path is not a project document of this repo', 400);
    const content = await this.deps.docs.read(root, path);
    if (content === null) {
      throw new AppError('file_unreadable', 'The document cannot be read (too large or not UTF-8 text)', 422);
    }
    return { path, size: info.size, tokens: this.deps.tokenizer.count(content), type, content };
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
   * each path against the roots, counts tokens and applies the workspace budget. Never throws:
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
      const budget = await this.deps.readBudget(workspaceId);
      const entries = applyBudget(
        loaded.map((d) => ({ path: d.path, source: d.source, tokens: d.tokens, missing: d.content === null })),
        budget,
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
   * deduped, in path order. No review budget (the brief has its own token budget). Reads are batched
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
      for (let i = 0; i < paths.length; i += READ_CONCURRENCY) {
        const batch = await Promise.all(
          paths.slice(i, i + READ_CONCURRENCY).map(async (path) => ({ path, text: await this.deps.docs.read(root, path) })),
        );
        for (const d of batch) if (d.text !== null) out.push({ path: d.path, text: d.text });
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
    const budget = await this.deps.readBudget(workspaceId);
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
    const effective: ProjectContextEntry[] = applyBudget(
      effectiveDocs.map((d) => {
        const doc = byPath.get(d.path);
        return { ...d, tokens: doc?.tokens ?? 0, missing: !doc?.readable };
      }),
      budget,
    );

    return {
      repo_id: repo.id,
      owner: { kind: owner.kind, id: owner.id, name: owner.name },
      items,
      total_tokens: sumTokens(items),
      budget,
      effective,
    };
  }
}
