---
type: regex
target: files
pattern: 'afterEach\(\s*(async\s*)?\(\)\s*=>\s*\{[^}]*useRealTimers\('
match: contains
weight: 1
---

vi.useRealTimers() is called inside afterEach, not only at the end of a test body
