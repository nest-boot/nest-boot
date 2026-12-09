---
"@nest-boot/auth": minor
---

Add `language` and `timezone` settings to users and workspaces. Language values use ISO 639-1 and time zones use IANA identifiers. Regenerate the database migration to add non-null columns defaulting to `en` and `UTC`.
