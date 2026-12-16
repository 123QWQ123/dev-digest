/** Branch the export commits to (never the default branch). */
export const CI_BRANCH = 'devdigest/ci';
export const WORKFLOW_FILE = 'devdigest-review.yml';

export const AGENTS_DIR = '.devdigest/agents/';
export const SKILLS_DIR = '.devdigest/skills/';
export const MEMORY_PATH = '.devdigest/memory.jsonl';
export const RUNNER_PATH = '.devdigest/runner/index.js';
export const WORKFLOW_PATH = `.github/workflows/${WORKFLOW_FILE}`;

/** Name of the artifact the runner uploads and the file inside it. */
export const ARTIFACT_NAME = 'devdigest-result';
export const RESULT_FILE = 'devdigest-result.json';

export const PR_TITLE = 'Add DevDigest CI review';
export const COMMIT_MESSAGE = 'Add DevDigest CI review';

/** Largest artifact (bytes) a refresh will download. */
export const MAX_ARTIFACT_BYTES = 1_000_000;
/** Newest completed runs inspected per installation on one refresh. */
export const RUNS_PER_INSTALLATION = 30;
/** Overall deadline for ingesting one installation. */
export const INSTALLATION_DEADLINE_MS = 60_000;
export const RUNS_LIMIT = 100;
export const TAB_RUNS_LIMIT = 20;

/** Pinned third-party actions (full commit SHAs; the comment names the tag). */
export const ACTION_CHECKOUT = 'actions/checkout@11d5960a326750d5838078e36cf38b85af677262'; // v4.4.0
export const ACTION_SETUP_NODE = 'actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020'; // v4.4.0
export const ACTION_UPLOAD_ARTIFACT =
  'actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02'; // v4.6.2
