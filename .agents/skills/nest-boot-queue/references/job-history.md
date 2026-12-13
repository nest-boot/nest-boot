# Optional Persisted Job History (`@nest-boot/job-history`)

## Setup & Auto-Registered `JobEntity`

Call `JobHistoryModule.forRoot()` (or `JobHistoryModule.forRoot({ decorators })` / `forRootAsync({ decorators, ... })`) in `AppModule` to mount `JobResolver` (`decorators` is a synchronous top-level option; importing bare `JobHistoryModule` only provides `JobService` without mounting the GraphQL resolver):

- `JobHistoryModule` automatically registers `DatabaseModule.forFeature({ entities: [JobEntity] })` (UUIDv7 `job` table), `AuthModule`, `GraphQLConnectionModule`, and internal `JobQueue` (`job`) + `SyncProcessor` / `CleanupProcessor`.
- Do **not** create a `mikro-orm.config.ts` or manually pass `JobEntity` into `DatabaseModule.forRoot`; `nb database migration create` discovers `JobEntity` automatically through `AppModule`.
- Ensure at least one worker process consumes the `job` queue (`nb queue start` or `nb queue start --queue job ...`) so `QueueEvents` snapshots sync to PostgreSQL and the built-in daily `00:00 UTC` 30-day retention cleanup runs.

Job history follows live Redis events. During shutdown it waits for snapshots already received by its listeners to be queued. A completion or failure event still waiting to be read can be missed, and restarting the application does not replay it.

### Registering queryable job histories

All registered business queues synchronize to the `job` table. Register each queryable job in its business module. Visibility matches the exact Redis queue and job name together. Include `userId` or `workspaceId` in the payload for the corresponding ownership scope.

```ts
import { JobHistoryModule } from "@nest-boot/job-history";
import { QueueModule } from "@nest-boot/queue";
import { Module } from "@nestjs/common";

import { GenerateReportJob } from "./jobs/generate-report.job.js";
import { GenerateReportProcessor } from "./processors/generate-report.processor.js";
import { ReportQueue } from "./queues/report.queue.js";

@Module({
  imports: [QueueModule, JobHistoryModule.forFeature([GenerateReportJob])],
  providers: [ReportQueue, GenerateReportJob, GenerateReportProcessor],
})
export class ReportModule {}
```

### Ownership & Privacy Boundaries

The `job` table intentionally does **not** use PostgreSQL RLS; `JobService` enforces authorization and scope isolation in code:

- **User jobs** (`currentUser` / user job queries): Matches `job.data.userId === currentUser.id`.
- **Workspace jobs** (`workspaceJobs` / workspace job queries): Requires active workspace membership + read authorization and matches `job.data.workspaceId === currentWorkspace.id`.
- **System jobs**: Accessible only to authenticated administrator **User sessions** (never API keys) when both `userId` and `workspaceId` are absent or `null` in `job.data`.
- Raw `data`, `returnValue`, and `failedReason` payloads are omitted from the public GraphQL `Job` type to prevent leaking internal parameters or stack traces.
