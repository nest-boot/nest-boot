---
"@nest-boot/database": minor
"@nest-boot/auth": minor
---

Use `DatabaseSession` in request-context middleware before `"database"` to contribute the initial role and session variables. Contributions combine with the root session factory. Duplicate roles or variable names stop the request before the first fork.

`AuthModule` now initializes HTTP database sessions as `anonymous` with empty identity variables. Auth owns those settings and preserves independent application variables during identity changes. CLI and background contexts keep their existing defaults.
