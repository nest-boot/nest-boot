# @nest-boot/job-history

Optional Job history and authenticated GraphQL queries for
[`@nest-boot/queue`](../queue/README.md). Redis remains responsible for queue state
and processing; the database stores asynchronous history snapshots.

## Setup and visibility

Configure the application's `DatabaseModule`, `GraphQLModule` and `AuthModule` in
`AppModule`, then call `JobHistoryModule.forRoot()` (or `JobHistoryModule.forRoot({ decorators })` /
`JobHistoryModule.forRootAsync({ decorators, ... })` with synchronous top-level `decorators`
to attach additional class decorators to `JobResolver`). `JobHistoryModule` imports
`QueueModule`, `AuthModule`, `GraphQLConnectionModule`, `RequestContextModule`, and
`DatabaseModule` internally, registers `JobEntity` with `DatabaseModule` automatically,
and does not depend on `@nest-boot/schedule`. Create the `job` table through standard
application migrations, and import `JobHistoryModule` directly in any feature module that
injects `JobService`.
History IDs use UUIDv7. `(queue, jobId)` identifies the source Redis job.

All registered business queues synchronize to the `job` table. Call `JobHistoryModule.forFeature` in the business module that provides the job. In this example, `ReportModule` belongs to the application. Visibility matches the exact Redis queue and job name together. The `job` table stores the original input in `payload` and submission metadata in `headers`. Both JSONB columns can be null until a full snapshot arrives. The `auth-user-id` and `auth-workspace-id` headers determine ownership. A job carrying both user and workspace IDs is visible in both lists. Plain jobs without either ID are system jobs.

When upgrading from nested identity fields, stop submissions and drain queued jobs and history events. Stop workers, migrate existing rows and rebuild ownership indexes before starting Queue, Auth and Job History together. See `Migration20261230121419` and `Migration20261230121825` in Project Manager.

Drain pending tasks and history events before switching producers and workers together. New databases create both JSONB columns directly. For existing installations, archive old records and review the generated migration before replacing `data` and rebuilding the ownership indexes. Rows missing both nested IDs can appear in administrator system history.

```ts
import { AuthModule } from "@nest-boot/auth";
import { JobHistoryModule } from "@nest-boot/job-history";
import { QueueModule } from "@nest-boot/queue";
import { Module } from "@nestjs/common";

import { GenerateReportJob } from "./jobs/generate-report.job.js";
import { GenerateReportProcessor } from "./processors/generate-report.processor.js";
import { ReportQueue } from "./queues/report.queue.js";

@Module({
  imports: [
    AuthModule,
    QueueModule,
    JobHistoryModule.forFeature([GenerateReportJob]),
  ],
  providers: [ReportQueue, GenerateReportJob, GenerateReportProcessor],
})
export class ReportModule {}
```

Each listed class must already be a Nest provider. With no feature registrations, scoped queries return no records. Registrations can expose previously synchronized history within the retention period.

## Queries and authorization

Use `job(id: ID!)` with the history ID. A registered job is visible if it matches
any scope available to the caller. Missing or inaccessible jobs return `null`.
Nested lists require the parent ID to match the current user or authorized workspace.

| Query                   | Access scope                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `currentUser.jobs`      | `headers["auth-user-id"]` matches the current user                                                    |
| `currentWorkspace.jobs` | `headers["auth-workspace-id"]` matches the selected workspace after membership and read authorization |
| `jobs`                  | Both owner fields are absent or JSON null, with administrator authorization                           |

System account jobs without a workspace appear in system history.
System reads use AuthModule's configured `features.user.adminRoles`. API keys do not inherit
their owner's administrator access. Empty strings count as present owner values.
User and workspace scopes can overlap when a task carries both IDs. Missing
identity or unauthorized workspace access is rejected.

`JobService` exposes `getJob`, `getJobOrThrow`, `getUserJobConnection`, `getWorkspaceJobConnection`
and `getSystemJobConnection`. Scoped reads combine ownership and the registered job identities in the database query. Job history has no database RLS; direct ORM access
is a trusted internal operation, so request handlers use the scoped methods.

GraphQL exposes `id`, `queue`, `name`, `status`, finite numeric `progress`,
`createdAt`, `updatedAt`, `startedAt` and `finishedAt`. Other progress values return null.
Payloads, results, errors, native job IDs and event versions remain private.
Connections support queue, name, status and creation-time filters. CREATED_AT is
the only selectable sort key and defaults to descending. The history ID breaks timestamp
ties internally. User/workspace expression indexes and a partial system index
support these scoped cursor reads.

## Synchronization and retention

Use `jobService.getJob(id)` for a database-only lookup by history ID.
When the producer needs a history ID immediately, pass the job returned by
`add()` to `jobService.getJob(job)`. Both forms require a visible job type.
A submitter can receive their own result with a write-only credential when the actor and credential IDs match the submission. Reading history by ID still requires the usual read permissions.
Use `getJobOrThrow` with either input to throw `NotFoundException` when `getJob` would return `null`.

The producer lookup first checks the database for the queue, job ID, name and
submitter. If no matching record exists, it reads the job retained in Redis
and fills missing history only when the name and submitter match. Queue can
reuse a job ID on deduplication, so the retained payload and creation time win.
Keep jobs in Redis until their first snapshot is persisted.

JobService subscribes to registered queues before their event readers start,
including producer-only instances. It forwards snapshots to the built-in `job`
queue, deduplicating qualified source names and Redis Stream IDs for 24 hours.
The Job worker compares bigint `(lastEventMs, lastEventSeq)` pairs atomically and
only applies newer events. Events from its own queue are excluded to prevent
recursion. Database write failures retry up to 20 times with exponential backoff.

Queue event readers listen for new events without startup replay. Connection
readiness does not guarantee that the first stream read has started. Retain source
jobs long enough to capture full snapshots; when a source job is already removed,
only metadata carried by the event remains available.

Start all registered consumers with `nb queue start`, or use
`nb queue start --queue job` for synchronization and cleanup alone. When filtering,
select `job` explicitly in the process intended to persist history. Shutdown drains
source Workers, detaches the history listeners, waits for pending submissions, and
then stops the Job Worker. QueueManager closes the shared event readers. A
completion or failure event still waiting to be read can leave history at the
previous state after restart.

The built-in JobQueue handles `sync` and `cleanup`. One shared schedule on
the `job` queue runs cleanup daily at 00:00 UTC. Cleanup deletes records inactive
for more than 30 days in guarded batches of 1000, regardless of status. Records
without an applied event use `createdAt`. Redis jobs remain intact; later events
recreate deleted records with a new ID. Cleanup only requires the `job` worker. Queue registers the rule directly without `ScheduleModule`.

## Tests

Unit tests sit beside their source files. End-to-end suites live in `test/`:

- `job.resolver`: visibility, ownership, authorization, filters and cursors through HTTP.
- `job-queries`: synchronized Redis history through the GraphQL API.
- `job.processor`: atomic event ordering and retention against PostgreSQL.
- `job.service`: producer-only event forwarding without historical replay.
- `job.entity`: schema, UUIDv7 IDs, bigint columns and query indexes.
- `job-history`: multiple application instances, deduplication, retries and shutdown.

Build before running end-to-end tests because they import the package output:

```bash
pnpm --filter @nest-boot/job-history build
pnpm --filter @nest-boot/job-history test
REDIS_URL=redis://localhost:6379 \
QUEUE_TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres \
pnpm --filter @nest-boot/job-history test:e2e
```

Each database suite creates and removes its own database; the PostgreSQL test user
needs permission to create databases and the shared `authenticated` test role.
Redis suites use isolated prefixes and remove their own keys.
