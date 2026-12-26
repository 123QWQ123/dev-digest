import type { CiPostAs } from '@devdigest/shared';
import {
  ACTION_CHECKOUT,
  ACTION_SETUP_NODE,
  ACTION_UPLOAD_ARTIFACT,
  ARTIFACT_NAME,
  RESULT_FILE,
  RUNNER_PATH,
} from '../constants.js';

export interface WorkflowOptions {
  postAs: CiPostAs;
  includeReopened: boolean;
}

/**
 * The GitHub Actions workflow text. A fixed template: no agent or user text is
 * interpolated (only the closed `postAs` enum and the trigger list).
 */
export function buildWorkflow({ postAs, includeReopened }: WorkflowOptions): string {
  const types = includeReopened ? 'opened, synchronize, reopened' : 'opened, synchronize';
  return `name: DevDigest Review

on:
  pull_request:
    types: [${types}]

permissions:
  contents: read
  pull-requests: write

concurrency:
  group: devdigest-review-\${{ github.event.pull_request.number }}
  cancel-in-progress: true

jobs:
  review:
    name: DevDigest Review
    # Fork PRs get no secrets, so they are skipped.
    if: github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: ${ACTION_CHECKOUT}
        with:
          persist-credentials: false
      - uses: ${ACTION_SETUP_NODE}
        with:
          node-version: 22
      # Placeholder until a published review action exists; the bundled runner below does the work.
      # - uses: devdigest/review-action@v1
      - name: Run DevDigest review
        run: node ${RUNNER_PATH}
        env:
          OPENROUTER_API_KEY: \${{ secrets.OPENROUTER_API_KEY }}
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
          PR_NUMBER: \${{ github.event.pull_request.number }}
          DEVDIGEST_POST_AS: ${postAs}
      - uses: ${ACTION_UPLOAD_ARTIFACT}
        if: always()
        with:
          name: ${ARTIFACT_NAME}
          path: ${RESULT_FILE}
          if-no-files-found: ignore
`;
}
