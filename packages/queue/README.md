# @nest-boot/queue

Redis queues and singleton processors for Nest, built on BullMQ. Queue state and
processing require Redis only. Database records and authenticated GraphQL queries
are provided separately by [`@nest-boot/job-history`](../job-history/README.md).

## Usage

Set `REDIS_URL` (such as `redis://localhost:6379` in deployments, or `memory://` in single-process tests with `js-redis-server` installed), register `QueueModule.forRoot()` (or `QueueModule.forRoot(options)` / `QueueModule.forRootAsync(options)`) in `AppModule`, and import static `QueueModule` in each feature module that registers queue and processor providers:

```ts
// queues/email.queue.ts
import { BaseQueue, Queue } from "@nest-boot/queue";

@Queue()
export class EmailQueue extends BaseQueue {
  constructor() {
    super({ concurrency: 5 });
  }
}
```

```ts
// jobs/send-email.job.ts
import { ConfigService } from "@nest-boot/config";
import { BaseJob, Job } from "@nest-boot/queue";
import { z } from "zod";

import { EmailQueue } from "../queues/email.queue.js";

@Job(EmailQueue)
export class SendEmailJob extends BaseJob {
  readonly dataSchema = z.object({ to: z.email() });

  constructor(configService: ConfigService) {
    super({ attempts: Number(configService.get("EMAIL_ATTEMPTS", "3")) });
  }
}
```

```ts
// processors/send-email.processor.ts
import { type JobExecution, Processor } from "@nest-boot/queue";

import { SendEmailJob } from "../jobs/send-email.job.js";
import { NotificationService } from "../services/notification.service.js";

@Processor(SendEmailJob)
export class SendEmailProcessor {
  constructor(private readonly notificationService: NotificationService) {}

  async process(job: JobExecution<typeof SendEmailJob>): Promise<void> {
    await this.notificationService.deliverEmail(job.data.to);
  }
}
```

Import `ConfigModule` in the feature module to inject `ConfigService`. Register the queue, its jobs and their processors as singleton Nest providers. Queues with processors run one Worker each and dispatch by job name. Register a processor for every job on a queue you consume. Queues used only for submission need just the queue and job providers.

Set `concurrency`, `lockDuration` and other Worker options directly on the queue. The producer and Worker share common options such as `prefix`, `skipVersionCheck` and `settings.repeatStrategy`. Options passed to `super(...)` override root defaults.

`EmailQueue` defaults to `email` and `SendEmailJob` to `send-email`. An explicit name must be a kebab-case string literal. Use an explicit name to keep the Redis identity stable when renaming a class.

### Submitting jobs from a service

Register `EmailSubmissionService` in the feature module’s `providers` and inject `SendEmailJob` through its constructor. Use `add` for one job and `addBulk` for a batch of the same job type.

```ts
import { Injectable } from "@nestjs/common";

import { SendEmailJob } from "../jobs/send-email.job.js";

@Injectable()
export class EmailSubmissionService {
  constructor(private readonly sendEmailJob: SendEmailJob) {}

  send(to: string) {
    return this.sendEmailJob.add({ to });
  }

  sendBatch(recipients: string[]) {
    return this.sendEmailJob.addBulk(
      recipients.map((to) => ({ data: { to } })),
    );
  }
}
```

For ordinary jobs, options passed to `add(data, opts)` or to each item in `addBulk([{ data, opts }])` override the job's `super(...)` defaults, which override the queue's `defaultJobOptions`. For example, `sendEmailJob.add({ to }, { attempts: 4 })` overrides a job default of three attempts for that submission.

Unless you supply a `jobId`, `add` and `addBulk` generate a distinct UUID v7 for each job. BullMQ manages the execution IDs of scheduled jobs.

Declare recurring work with `@Cron` or `@Interval` from `@nest-boot/schedule`. A scheduler can call `job.add(data)` when it fires. See the [Schedule guide](../../apps/docs/content/docs/schedule.mdx).

Declare an optional `resultSchema` for a job that returns a value. The decorator checks the processor signature at compile time. Submission, consumption and completion validate the original JSON values with Zod. Handlers receive a native BullMQ job typed with `z.input`, including on retries after `updateData()`. Use the job provider for submissions and the queue for operations such as `getJob` and `getDelayed`.

## Consumers and events

Workers start explicitly. Configure a CLI entry point with `CommandFactory.run(AppModule)`, then run:

```bash
nb queue start
nb queue start --queue email
```

Without filters, all registered consumers start. Filters apply uniformly,
including job-history's `job` consumer; select it explicitly when filtering if the
same process should persist history. Unknown queue names or a CLI selection with
no consumers fail before Workers start. Applications can also inject
`QueueManager` and call `start(queueNames?)` after initialization.

Every registered queue has a native QueueEvents reader, including producer-only
applications. Readers listen for new events using BullMQ's default starting
position, without startup replay. Use the read-only `queue.queueEvents` getter
after application initialization and `queue.worker` after Worker startup.
The framework creates and closes these transports. `@nest-boot/queue` installs
BullMQ and exports `UnrecoverableError` and the `JobProgress`, `JobState` and
`JobSchedulerTemplateOptions` types. Declare `bullmq` in your application only
if your code imports it directly.

## Health checks

`QueueModule` imports `HealthCheckModule` and registers a check for
each discovered queue into `HealthCheckRegistry` by default (`healthCheck: true`). Provider
aliases share one check. Keys use `queue.<name>`, for example `queue.email`.
Checks use the existing connection, require readiness and read pause state within
1000 ms. A paused queue is healthy with `paused: true`; connection errors, closing
queues and timeouts report `down`. Repeated probes share a pending read for the
same queue. Checks do not measure Worker availability or job throughput.

Import `HealthCheckModule.forRoot()` in `AppModule` to expose the `/health`
endpoint (omitting `HealthCheckModule.forRoot()` leaves `/health` unmounted).
Pass `{ healthCheck: false }` to `QueueModule.forRoot` / `forRootAsync` to skip
registering queue health indicators.

See the [queue guide](https://github.com/nest-boot/nest-boot/blob/main/apps/docs/content/docs/queue.mdx)
for configuration, request context and typed API examples.

## Request context and authorized jobs

`add()` and `addBulk()` capture the current language and timezone. The worker restores them in a fresh `RequestContext` for each attempt. Read them through `RequestContext.getLanguage()` and `RequestContext.getTimezone()`. The framework reserves `__REQUEST_CONTEXT__` on the Redis payload and hides it from producers, queue reads and processors. Plain `BaseJob` tasks run without the submitter’s authorization.

For workspace jobs, enable workspaces and import `AuthModule` in the feature module. Extend `BaseAuthJob<JobPermission>` and inject `JobAuthService`. Declare the smallest set of actions needed for the input.

```ts
import { JobAuthService, type JobPermission } from "@nest-boot/auth";
import { BaseAuthJob, Job } from "@nest-boot/queue";
import { Inject } from "@nestjs/common";
import { z } from "zod";

import { Report } from "../entities/report.entity.js";
import { ReportQueue } from "../queues/report.queue.js";

@Job(ReportQueue)
export class GenerateReportJob extends BaseAuthJob<JobPermission> {
  @Inject(JobAuthService)
  protected readonly jobAuthService!: JobAuthService;

  readonly dataSchema = z.strictObject({ reportId: z.string() });

  permissions(): JobPermission[] {
    return [[Report, "read"]];
  }
}
```

Submit `generateReportJob.add({ reportId })` from a request with an authenticated workspace member. The framework stores actor IDs and approved actions under `__REQUEST_CONTEXT__.auth`. All items must pass authorization before a bulk submission writes to Redis. The worker trusts this snapshot, so restrict queue writes to trusted producers. Signing out or revoking a key does not cancel accepted work.

The Auth middleware restores the workspace, actor, restricted [ability](../auth/README.md) and [database](../database/README.md) session before processing. Call the usual service methods with their `@PreAuthorize` and per-record checks. There is no login session. Use `updateProgress()` for progress. Authorized jobs reject `updateData()`, scheduled templates and submitting another authorized job from a worker. Submit changed input as a new request.
