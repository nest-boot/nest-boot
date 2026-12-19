---
"@nest-boot/database": minor
---

Replace `mixinLoadBy` and `WithLoadBy` with typed `EntityRepository.loadBy(property, value)` and `loadByOrFail(property, value, options?)`. Migrate generated methods such as `loadByEmail(email)` to `loadBy("email", email)`. When a field matches multiple rows, the methods return the visible row with the lowest ID.
