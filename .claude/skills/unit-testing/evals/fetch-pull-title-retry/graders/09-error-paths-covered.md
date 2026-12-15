---
type: llm
focus: trace
weight: 1
---

The tests cover: success returns the title; 404 throws PullNotFoundError without retrying; another 4xx throws without retrying; a 5xx is retried with 500 ms then 1000 ms backoff; persistent 5xx gives up after the retries with the status in the error
