# Jobs and processors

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
    super({ attempts: configService.getNumber("EMAIL_ATTEMPTS", 3) });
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

Register the queue, its jobs and their processors as singleton Nest providers. Queues with processors run one Worker each and dispatch by job name. Register a processor for every job on a queue you consume. Queues used only for submission need just the queue and job providers.

Set `concurrency`, `lockDuration` and other Worker options directly on the queue. The producer and Worker share common options such as `prefix`, `skipVersionCheck` and `settings.repeatStrategy`. Options passed to `super(...)` override root defaults.

`EmailQueue` defaults to `email` and `SendEmailJob` to `send-email`. Use an explicit name to keep the Redis identity stable when renaming a class.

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

Declare recurring work with `@Cron` or `@Interval` from `@nest-boot/schedule`. A scheduler can call `job.add(payload)` when it fires. See the `nest-boot-schedule` skill.

For a fixed payload, call `job.schedule(id, options, payload)` on a plain job. Reusing the ID updates the schedule on that job’s queue. Only its worker is needed. Queue rejects schedules for `@RunAsSubmitter()` jobs. Pass `{ type: "cron", value: "0 0 * * *", timezone: "UTC" }` (UTC by default) or `{ type: "interval", value: 60000 }` (milliseconds). Use `job.queue.getJobSchedulerIds()` to list IDs and `job.queue.removeJobScheduler(id)` to remove a schedule.

Producer results, queue reads and Redis use `job.data = { payload, headers }`. The payload holds the original JSON input. `JobHeaders` is a `Record<string, string>`. The Auth provider selects `auth-` headers. Custom providers implement `select(headers)` and return `undefined` when their identity fields are absent. Other metadata, such as `language`, `timezone` and `trace-id`, does not establish identity. Queue supplies the headers independently, so a business field named `headers` stays inside the payload.

Declare `resultSchema` for jobs that return a value. The processor receives one `JobContext<typeof SendEmailJob>` per attempt. The worker parses the original JSON on each attempt. The processor reads the `z.output` of `payloadSchema` from `job.payload`, including defaults and transforms, and the verified submission metadata from `job.headers`. The worker validates the processor's return value against `resultSchema` and stores the original return value.

Use `job.updateProgress()`, `job.attemptsMade`, `job.maxAttempts` and `job.signal` inside the processor. The context also exposes `id`, `name` and `queueName`. During processing, `RequestContext.get(JobContext)` and `RequestContext.get(JOB_REF)` return the same instance. Before parsing, middleware can read the three identifiers from `JOB_REF`. Use the queue for management operations such as `getJob` and `getDelayed`.
