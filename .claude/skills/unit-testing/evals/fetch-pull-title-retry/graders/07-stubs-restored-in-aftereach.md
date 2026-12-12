---
type: regex
target: files
pattern: 'afterEach\(\s*(async\s*)?\(\)\s*=>\s*\{(?=[^}]*(unstubAllGlobals|restoreAllMocks)\()(?=[^}]*useRealTimers\()'
match: contains
weight: 1
---

The same afterEach restores both the fetch stub (vi.unstubAllGlobals / vi.restoreAllMocks) and the real timers (vi.useRealTimers)
