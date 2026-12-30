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
  readonly payloadSchema = z.object({ to: z.email() });

  constructor(configService: ConfigService) {
    super({ attempts: Number(configService.get("EMAIL_ATTEMPTS", "3")) });
  }
}
```

```ts
// processors/send-email.processor.ts
import { type JobContext, Processor } from "@nest-boot/queue";

import { SendEmailJob } from "../jobs/send-email.job.js";
import { NotificationService } from "../services/notification.service.js";

@Processor(SendEmailJob)
export class SendEmailProcessor {
  constructor(private readonly notificationService: NotificationService) {}

  async process(job: JobContext<typeof SendEmailJob>): Promise<void> {
    await this.notificationService.deliverEmail(job.payload.to);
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
      recipients.map((to) => ({ payload: { to } })),
    );
  }
}
```

For ordinary jobs, options passed to `add(payload, opts)` or to each item in `addBulk([{ payload, opts }])` override the job's `super(...)` defaults, which override the queue's `defaultJobOptions`. For example, `sendEmailJob.add({ to }, { attempts: 4 })` overrides a job default of three attempts for that submission.

Unless you supply a `jobId`, `add` and `addBulk` generate a distinct UUID v7 for each job. BullMQ manages the execution IDs of scheduled jobs.

Declare recurring work with `@Cron` or `@Interval` from `@nest-boot/schedule`. A scheduler can call `job.add(payload)` when it fires. See the [Schedule guide](../../apps/docs/content/docs/schedule.mdx).

For a fixed payload, call `job.schedule(id, options, payload)` on a plain job. Reusing the ID updates the schedule on that job’s queue. Only its worker is needed. Queue rejects schedules for `@RunAsSubmitter()` jobs. Pass `{ type: "cron", value: "0 0 * * *", timezone: "UTC" }` (UTC by default) or `{ type: "interval", value: 60000 }` (milliseconds). Use `job.queue.getJobSchedulerIds()` to list IDs and `job.queue.removeJobScheduler(id)` to remove a schedule.

Declare `resultSchema` for jobs that return a value. The processor receives one `JobContext<typeof SendEmailJob>` per attempt. The worker parses the original JSON on each attempt. The processor reads the `z.output` of `payloadSchema` from `job.payload`, including defaults and transforms, and the verified submission metadata from `job.headers`. The worker validates the processor's return value against `resultSchema` and stores the original return value.

Use `job.updateProgress()`, `job.attemptsMade`, `job.maxAttempts` and `job.signal` inside the processor. The context also exposes `id`, `name` and `queueName`. During processing, `RequestContext.get(JobContext)` and `RequestContext.get(JOB_REF)` return the same instance. Before parsing, middleware can read the three identifiers from `JOB_REF`. Use the queue for management operations such as `getJob` and `getDelayed`.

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
BullMQ and exports `UnrecoverableError` and the `JobProgress`, `JobState`, `JobScheduleOptions` and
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

`add()` and `addBulk()` capture the language and timezone at call time, then validate a JSON snapshot of the input. The worker restores them in a fresh `RequestContext` for each attempt. Read them through `RequestContext.getLanguage()` and `RequestContext.getTimezone()`. Producer results, queue reads and Redis use `job.data = { payload, headers }`. The payload holds the original JSON input. `JobHeaders` is a `Record<string, string>`. The Auth provider selects `auth-` headers. Custom providers implement `select(headers)` and return `undefined` when their identity fields are absent. Other metadata, such as `language`, `timezone` and `trace-id`, does not establish identity. Queue supplies the headers independently, so a business field named `headers` stays inside the payload. Plain `BaseJob` tasks run without the submitter’s authorization.

Import `AuthModule` in the feature module. Apply `@RunAsSubmitter()` from `@nest-boot/auth/queue` to the `BaseJob` subclass. Authorize the operation in the submitting service and keep the service checks in the worker.

```ts
import { RunAsSubmitter } from "@nest-boot/auth/queue";
import { BaseJob, Job } from "@nest-boot/queue";
import { z } from "zod";

import { ReportQueue } from "../queues/report.queue.js";

@Job(ReportQueue)
@RunAsSubmitter()
export class GenerateReportJob extends BaseJob {
  readonly payloadSchema = z.strictObject({ reportId: z.string() });
}
```

Submit `generateReportJob.add({ reportId })` from an authenticated request. User and administrator operations work without a workspace. Auth captures only the IDs present in the verified identity.

- A user contributes `auth-user-id`. Administrator permissions come from current grants at execution time.
- An active membership adds `auth-workspace-id` and `auth-workspace-member-id`. A workspace service account has no user ID.
- A system API key contributes `auth-system-account-id` and an authorized workspace ID when available. It has no membership.
- API keys and OAuth grants include `auth-api-key-id` or `auth-oauth-access-token-id` respectively.

Never copy request headers, keys or tokens into the job. `addBulk()` captures the submitter once for the entire batch, before asynchronous validation. The queue receives the batch only if every item passes validation. Restrict queue writes to trusted producers. Every attempt reloads the actor and checks current permissions, membership and credential validity as applicable. A session job can outlive sign-out. A revoked or expired credential fails the job without retrying. Temporary database failures follow the configured retry policy.

The Auth middleware restores the actor, any authorized workspace, restricted [ability](../auth/README.md) and [database](../database/README.md) session before processing. Call the usual service methods with their `@PreAuthorize` and per-record checks. There is no login session. Use `updateProgress()` for progress. Authorized jobs reject `updateData()`, scheduled templates and submitting another authorized job from a worker. Submit changed input as a new request.
