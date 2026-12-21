---
"@nest-boot/database": minor
---

Add protected `EntityRepository.createLoader()` for custom batched reads. Repository loaders release each batch at dispatch so long-lived managers can reclaim completed batches.

Support `disableIdentityMap` and `refresh` on `load()`, `loadBy()` and both `OrFail` variants. Concurrent reads with matching options now batch even when the identity map is globally disabled. Finish pending reads before switching managers or sessions, since a context change rejects the affected batch.
