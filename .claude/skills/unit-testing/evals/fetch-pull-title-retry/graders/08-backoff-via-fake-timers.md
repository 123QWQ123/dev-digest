---
type: regex
target: files
pattern: 'advanceTimersByTime(Async)?\(|runAllTimers(Async)?\(|runOnlyPendingTimers(Async)?\('
match: contains
weight: 1
---

Retry backoff is driven by advancing fake timers
