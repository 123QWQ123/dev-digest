# Run duration format

`formatRunDuration(startedAt, finishedAt)` (`src/platform/duration.ts`) turns an agent run's
start/finish timestamps into a short human-readable string for logs and the run timeline.

- Finished run: the time between start and finish, e.g. `1m 12s`.
- Running run (`finishedAt = null`): measured up to now.
- `DURATION_STYLE=compact` in `.env` shows only the largest unit (`1m`).
