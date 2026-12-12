# Weekly PR digest

Spec ID: SPEC-21
Status: approved
Created: 2026-11-20

## Acceptance criteria

- **AC-1** WHEN the user opens the Digests tab of a repo, the Digests tab shall list the repo's digests newest first, at most 20. Verification: test.
- **AC-2** WHEN the user clicks "Generate digest", `POST /api/repos/:repoId/digests` shall create a digest from the PRs merged in the last 7 days. Verification: test.
- **AC-3** IF the LLM provider returns an error, THEN the Digests tab shall show the message key `digests.error.generate` and keep the previous list. Verification: test.
- **AC-4** WHEN the user clicks "Export CSV", the Digests tab shall download the listed digests as a CSV file. Verification: demonstration.
- **AC-5** WHILE a digest is being generated, the "Generate digest" button shall be disabled. Verification: test.
