---
"@nest-boot/database": minor
"@nest-boot/custom-view": patch
---

Use `EntityRepository.load()` and `loadOrFail()` with `{ disableIdentityMap: true }` to batch detached reads separately from managed entities. Batching also works when the identity map is disabled globally. Custom View uses this option to recheck saved filters and sharing on every subscription event. Upgrade Database and Custom View together.
