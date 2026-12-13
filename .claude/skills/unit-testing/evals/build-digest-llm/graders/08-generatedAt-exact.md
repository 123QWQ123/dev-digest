---
type: regex
target: files
pattern: 'setSystemTime\(.*generatedAt\)\.to(Be|Equal)\((?!\s*expect\.)'
match: contains
flags: s
weight: 1
---

The clock is fixed with setSystemTime and generatedAt is asserted with toBe/toEqual against a fixed value (not expect.any)
