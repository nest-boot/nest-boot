---
"@nest-boot/request-context": minor
"@nest-boot/i18n": minor
"@nest-boot/graphql-connection": minor
---

Add request-scoped language and timezone helpers for HTTP, commands and workers. Translations honor the scoped language and per-call overrides.

Send an IANA timezone name or a fixed offset such as `+08:00` in `x-timezone` for calendar filters. Missing or invalid zones now use the runtime timezone instead of UTC or a validation error. Existing clients can still send `x-timezone-offset` when the new header is absent. Named zones use the offset at each calendar boundary, including daylight saving transitions.
