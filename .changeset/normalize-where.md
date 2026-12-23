---
"@nest-boot/database": minor
---

Add `normalizeWhere` to combine scalar equalities, fold same-field equality alternatives into `$in`, intersect lists and tighten numeric ranges in MikroORM queries. Use `normalizeUuid` to match standard UUIDs case-insensitively in filters and repository loaders. Repository loaders query other UUID spellings individually so PostgreSQL can match them.
