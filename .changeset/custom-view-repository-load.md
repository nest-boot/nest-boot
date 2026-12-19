---
"@nest-boot/custom-view": patch
---

Batch saved view reads through `EntityRepository.load()` while checking visibility and resource type for each caller. Concurrent lookups with and without a resource type now share a query.
