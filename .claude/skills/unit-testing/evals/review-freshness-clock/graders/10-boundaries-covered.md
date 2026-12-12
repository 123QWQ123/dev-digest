---
type: llm
focus: trace
weight: 1
---

The tests cover pending (running status and null finishedAt), the fresh/stale boundary at exactly maxAgeMs and just past it, a custom maxAgeMs, and every formatAge bucket (just now, minutes, hours, days) including the 1m/60m/24h transitions
