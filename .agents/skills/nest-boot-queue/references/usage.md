# Jobs, processors and schedulers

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
    super({ attempts: configService.get<number>("email.attempts") ?? 3 });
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

Register the queue, its jobs and their processors as singleton Nest providers. Queues with processors run one Worker each and dispatch by job name. Register a processor for every job on a queue you consume. Queues used only for submission need just the queue and job providers.

Set `concurrency`, `lockDuration` and other Worker options directly on the queue. The producer and Worker share common options such as `prefix`, `skipVersionCheck` and `settings.repeatStrategy`. Options passed to `super(...)` override root defaults.

`EmailQueue` defaults to `email` and `SendEmailJob` to `send-email`. An explicit name must be a kebab-case string literal. Use an explicit name to keep the Redis identity stable when renaming a class.

### Submitting jobs from a service

Register `EmailSubmissionService` in the feature module’s `providers` and inject `SendEmailJob` through its constructor. The three methods submit one job, submit a batch of the same job type, and create or update a daily schedule at 09:00 UTC.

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

  scheduleDaily(to: string) {
    return this.sendEmailJob.upsertJobScheduler(
      `daily-email-${to}`,
      { pattern: "0 9 * * *", tz: "UTC" },
      { to },
    );
  }
}
```

For ordinary jobs, options passed to `add(data, opts)` or to each item in `addBulk([{ data, opts }])` override the job's `super(...)` defaults, which override the queue's `defaultJobOptions`. For example, `sendEmailJob.add({ to }, { attempts: 4 })` overrides a job default of three attempts for that submission.

For scheduled jobs, `upsertJobScheduler(id, repeat, data, opts?)` uses the same precedence for supported template options such as `attempts`, `backoff`, and `removeOnComplete`. BullMQ uses `repeat` to determine when each job is due and generates its job ID. For example, an hourly cron schedule is due on the hour even if the job has a default `delay` of 60 seconds. The template excludes `delay`, `jobId`, `deduplication`, and `repeat`. Reusing the scheduler `id` updates the existing schedule. [BullMQ Job Schedulers](https://docs.bullmq.io/guide/job-schedulers/)

Declare an optional `resultSchema` for a job that returns a value. The decorator checks the processor signature at compile time. Submission, consumption and completion validate the original JSON values with Zod. Handlers receive a native BullMQ job typed with `z.input`, including on retries after `updateData()`. Use the job provider for submissions and the queue for operations such as `getJob` and `getDelayed`. Queue providers expose management operations. Only job providers expose `add`, `addBulk`, and `upsertJobScheduler`.

## Distributed Cron & Interval Schedulers (`schedulers/<stem>.scheduler.ts`)

`@nest-boot/schedule` builds on BullMQ Job Schedulers (`schedule` queue, default `timezone: "UTC"`, default `concurrency: 1`) so multi-replica deployments do not fire duplicate cron ticks. Keep scheduler methods lightweight (delegate to a Service or enqueue heavy per-tenant work onto a domain queue):

```ts
import { Cron } from "@nest-boot/schedule";
import { Injectable } from "@nestjs/common";

import { IssueLifecycleService } from "../services/issue-lifecycle.service.js";

@Injectable()
export class IssueRetentionScheduler {
  constructor(private readonly issueLifecycleService: IssueLifecycleService) {}

  @Cron("0 * * * *")
  async purgeDeletedIssues(): Promise<void> {
    await this.issueLifecycleService.purgeDeletedIssues();
  }
}
```

Ensure a worker process consumes the `schedule` queue (`nb queue start` or `nb queue start --queue schedule`).
