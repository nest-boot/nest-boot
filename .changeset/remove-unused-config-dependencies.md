---
"@nest-boot/database": patch
"@nest-boot/graphql-rate-limit": patch
---

Remove the unused direct dependency on `@nest-boot/config` from `@nest-boot/graphql-rate-limit`. Remove the unused `dotenv` development dependency and the duplicate development declaration for `dataloader` from `@nest-boot/database`.
