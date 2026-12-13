---
type: regex
target: files
pattern: 'vi\.mock\('
match: not_contains
weight: 1
---

The tests do not use vi.mock to replace modules
