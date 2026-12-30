---
name: nest-boot-job-history
description: Set up persisted job history and scoped GraphQL progress queries in Nest Boot v8. Use when exposing jobs to users or workspaces, or diagnosing missing or stale job history.
---

# Nest Boot job history

## Enable reads

`JobHistoryModule.forRoot()` mounts `JobResolver` and registers `JobEntity` via `DatabaseModule.forFeatureAsync` without `mikro-orm.config.ts`. Generate and apply the migration for the `job` table. Enable Auth workspaces for workspace reads. `JobService` enforces user, workspace and system access because the table has no RLS.

Registered queues already feed the writer. Import `JobHistoryModule.forFeature([ExportJob])` where the job is provided to expose its exact Redis queue and job name, including retained records. Use `@RunAsSubmitter()` to capture the verified actor. History stores the original input and submission metadata in separate JSONB columns, `payload` and `headers`. Rows without `auth-user-id` and `auth-workspace-id` count as system jobs, including system account submissions without a workspace. Drain old jobs and archive old rows before replacing an existing `data` column. The Project Manager baseline starts from an empty database.

Start both consumers with `nb queue start --queue exports --queue job`. Query `job(id: …)` with the history ID from `currentWorkspace.jobs`, `currentUser.jobs` or the system-only root `jobs`. The detail query combines authorized scopes. Nested lists require a matching parent ID. The queue job ID identifies the Redis job. GraphQL returns status and finite numeric progress while keeping payloads, results and errors private.

## Return a history ID from a mutation

Pass the producer result to `jobService.getJobOrThrow(job)` and return the record’s `id`. On a database miss, `getJob(job)` checks the retained job through Queue and only fills the snapshot when the name and submitter match. Deduplication can retain another submission. Never assign ownership from the caller’s payload. `getJob(id)` reads the database by history ID and enforces read access. Both forms return `null` when unavailable. `getJobOrThrow` raises `NotFoundException`.

## Diagnose missing history

- **Missing row** — Check the migration and the `job` worker. Verify producers and workers share the Redis connection and prefix. Writes are asynchronous.
- **Hidden row** — Check the registered pair and owner. Workspace reads require an authorized current workspace and matching `headers["auth-workspace-id"]`. User reads match `headers["auth-user-id"]`. System reads require an administrator user session and both IDs absent or null.
- **Stale row** — Shutdown can lose a terminal event. Restart does not replay it. The `job` worker runs the built-in `cleanup` schedule daily at 00:00 UTC and prunes rows inactive for over 30 days. Queue registers it directly, so a `schedule` worker is unnecessary for cleanup.
