---
name: nest-boot-job-history
description: Set up persisted job history and scoped GraphQL progress queries in Nest Boot v8. Use when exposing jobs to users or workspaces, or diagnosing missing or stale job history.
---

# Nest Boot job history

## Enable reads

`JobHistoryModule.forRoot()` mounts `JobResolver` and registers `JobEntity` via `DatabaseModule.forFeatureAsync` without `mikro-orm.config.ts`. Generate and apply the migration for the `job` table. Enable Auth workspaces for workspace reads. `JobService` enforces user, workspace and system access because the table has no RLS.

Registered queues already feed the writer. Import `JobHistoryModule.forFeature([ExportJob])` where the job is provided to expose its exact Redis queue and job name, including retained records. Use `BaseAuthJob` to capture the verified actor. Rows missing both nested IDs count as system jobs, including retained legacy rows. Drain legacy jobs and apply the index migration before switching workers.

Start both consumers with `nb queue start --queue exports --queue job`. Query `job(id: …)` with the history ID from `currentWorkspace.jobs`, `currentUser.jobs` or the system-only root `jobs`. The detail query combines authorized scopes. Nested lists require a matching parent ID. The BullMQ ID identifies the Redis job. GraphQL returns status and finite numeric progress while keeping payloads, results and errors private.

## Diagnose missing history

- **Missing row** — Check the migration and the `job` worker. Verify producers and workers share the Redis connection and prefix. Writes are asynchronous.
- **Hidden row** — Check the registered pair and owner. Workspace reads require an authorized current workspace and matching `data.__REQUEST_CONTEXT__.auth.workspaceId`. User reads match `data.__REQUEST_CONTEXT__.auth.userId`. System reads require an administrator user session and both IDs absent or null.
- **Stale row** — Shutdown can lose a terminal event. Restart does not replay it. The history worker prunes rows after 30 days of inactivity.
