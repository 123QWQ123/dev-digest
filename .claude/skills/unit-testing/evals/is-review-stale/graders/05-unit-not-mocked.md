---
type: regex
target: files
pattern: 'vi\.(mock|doMock)\(|vi\.spyOn\([^\n]*isReviewStale'
match: not_contains
weight: 1
---

isReviewStale itself is not mocked: no vi.mock / vi.doMock of a module and no vi.spyOn on isReviewStale
