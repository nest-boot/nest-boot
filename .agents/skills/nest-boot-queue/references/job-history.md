# Optional Persisted Job History (`@nest-boot/queue-api`)

## Setup & Auto-Registered `JobEntity`

Call `QueueApiModule.forRoot()` (or `QueueApiModule.forRoot({ decorators })` / `forRootAsync({ decorators, ... })`) in `AppModule` to mount `JobResolver` (`decorators` is a synchronous top-level option; importing bare `QueueApiModule` only provides `JobService` without mounting the GraphQL resolver):

- `QueueApiModule` automatically registers `DatabaseModule.forFeature({ entities: [JobEntity] })` (UUIDv7 `job` table), `AuthModule`, `GraphQLConnectionModule`, and internal `JobQueue` (`job`) + `JobProcessor`.
- Do **not** create a `mikro-orm.config.ts` or manually pass `JobEntity` into `DatabaseModule.forRoot`; `nb database migration create` discovers `JobEntity` automatically through `AppModule`.
- Ensure at least one worker process consumes the `job` queue (`nb queue start` or `nb queue start --queue job ...`) so `QueueEvents` snapshots sync to PostgreSQL and the built-in daily `00:00 UTC` 30-day retention cleanup runs.

## Opt-In Visibility & Scope Rules (`@QueueVisible()`)

By default, queues are hidden from GraphQL `Job` queries. Decorate user- or workspace-facing queues with `@QueueVisible()`:

```ts
import { BaseQueue, Queue } from "@nest-boot/queue";
import { QueueVisible } from "@nest-boot/queue-api";
import { z } from "zod";

@QueueVisible()
@Queue()
export class ExportQueue extends BaseQueue {
  readonly jobSchemas = {
    "generate-csv": {
      data: z.object({
        workspaceId: z.uuid(),
        requestedByMemberId: z.uuid(),
      }),
    },
  };
}
```

### Ownership & Privacy Boundaries

The `job` table intentionally does **not** use PostgreSQL RLS; `JobService` enforces authorization and scope isolation in code:

- **User jobs** (`currentUser` / user job queries): Matches `job.data.userId === currentUser.id`.
- **Workspace jobs** (`workspaceJobs` / workspace job queries): Requires active workspace membership + read authorization and matches `job.data.workspaceId === currentWorkspace.id`.
- **System jobs**: Accessible only to authenticated administrator **User sessions** (never API keys) when both `userId` and `workspaceId` are absent or `null` in `job.data`.
- Raw `data`, `returnValue`, and `failedReason` payloads are omitted from the public GraphQL `Job` type to prevent leaking internal parameters or stack traces.
