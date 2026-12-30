---
"@nest-boot/auth": minor
"@nest-boot/queue": minor
"@nest-boot/job-history": major
---

Capture language and timezone for queue jobs. Use `BaseAuthJob` and `JobAuthService` to restore a workspace member's approved actions and database session before processing.

Job History now queries identity fields under `__REQUEST_CONTEXT__.auth`. Drain pending jobs and history events, upgrade producers and workers together, and apply the new JSONB indexes. Queries ignore top-level owner fields. Retained rows missing both nested IDs can appear in administrator system history.
