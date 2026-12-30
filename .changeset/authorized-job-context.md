---
"@nest-boot/auth": minor
"@nest-boot/queue": minor
"@nest-boot/job-history": minor
---

Capture language, timezone and any submitter credentials by ID at submission time, once per batch. Apply `@RunAsSubmitter()` from `@nest-boot/auth/queue` to a `BaseJob` subclass to revalidate the workspace member and original credential and rebuild the current ability and database session on every attempt.

Custom `JobAuthorization` providers can prepare the initial database session before the worker creates its entity manager. Queue converts `UnauthorizedException` to a non-retryable failure only during identity restoration.

Job History replaces the `data` column with two nullable JSONB columns, `payload` and `headers`. Ownership queries and indexes use `headers.auth`. Immediate registration checks the job retained in Redis so a deduplicated submission cannot claim another submitter's history. After Redis removes a job, registration requires an existing matching history record.

Drain pending jobs and history events, upgrade producers and workers together, and apply the new JSONB indexes. Archive old records before the upgrade. Project Manager uses a fresh database baseline. Existing installations need their own migration to replace `data`. Retained rows missing both nested IDs can appear in administrator system history.
