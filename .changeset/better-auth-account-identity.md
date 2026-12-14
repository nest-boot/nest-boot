---
"@nest-boot/auth": minor
---

**Breaking change in v8.** Upgrade Better Auth to 1.7.30 or later. Accounts now use the unique pair `providerId` and `accountId`. Remove `issuer` from account queries, types and writes. Generate a database migration to replace the account uniqueness constraint and drop the column. The example server uses a new migration baseline for empty databases.
