---
name: nest-boot-job-history
description: Set up persisted job history and scoped GraphQL progress queries in Nest Boot v8. Use when exposing jobs to users or workspaces, or diagnosing missing or stale job history.
---

# Job history in Nest Boot v8

## Enable reads

1. In an application with queue, database, GraphQL and auth configured, import `JobHistoryModule.forRoot()` in the root module to mount the queries. For workspace queries, enable `features.workspace.enabled` in the auth module. The module registers `JobEntity` automatically. Generate and apply the database migration that creates the `job` table.
2. In the business module that provides the job, include `JobHistoryModule.forFeature([ExportJob])` in `imports`. The class must already be registered in `providers`. The registration makes its exact Redis `(queue, name)` pair queryable, including existing records within retention. All registered business queues already feed the history writer.
3. Include the authorized `workspaceId` or `userId` in the job's Zod schema and payload. Start the business worker and the internal history worker, for example `pnpm exec nb queue start --queue exports --queue job`.
4. Use `workspaceJobs` or `userJobs` to find the row. Pass the returned history UUID to `workspaceJob(id: …)` or `userJob(id: …)`. BullMQ's job ID identifies the source Redis job. GraphQL exposes status and finite numeric progress. Payloads, results, and failure details stay private.

## Diagnose missing history

- **No database row:** Check the migration, Redis connection and prefix, and the `job` consumer. Persistence is asynchronous.
- **Row exists but is invisible:** Check the feature registration and both parts of the job identity, then the authenticated scope. Workspace reads require authorized membership and matching `data.workspaceId`. User reads match `data.userId`. System queries require an administrator user session and both owner fields absent or null. API keys cannot read system history. Use the scoped `JobService` queries in application code; ownership is enforced there and the table has no RLS.
- **Status is stale or the row expired:** An unread terminal event can be missed during shutdown. Restart does not replay it. The internal history worker prunes rows after 30 days of inactivity.
