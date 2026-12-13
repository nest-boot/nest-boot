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

  constructor(config: ConfigService) {
    super({ attempts: config.get<number>("email.attempts") ?? 3 });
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
  constructor(private readonly notifications: NotificationService) {}

  async process(job: JobExecution<typeof SendEmailJob>): Promise<void> {
    await this.notifications.deliverEmail(job.data.to);
  }
}
```

Register the queue, its jobs and their processors as singleton Nest providers. Each queue runs one Worker that dispatches by the job name stored in Redis. A producer-only application can register just the queue and jobs. A consumer needs a processor for every registered job on each selected queue.

Set `concurrency`, `lockDuration` and other Worker options directly on the queue. The producer and Worker share common options such as `prefix`, `skipVersionCheck` and `settings.repeatStrategy`. Options passed to `super(...)` override root defaults.

`EmailQueue` defaults to `email` and `SendEmailJob` to `send-email`. An explicit name must be a kebab-case string literal. Use an explicit name to keep the Redis identity stable when renaming a class. For legacy names with uppercase letters or underscores, stop submissions and recurring schedules under the old name. Let the old Worker finish waiting, delayed and retrying jobs before starting consumers, producers and schedules with the new name.

Inject `SendEmailJob` and call `sendEmailJob.add({ to }, { attempts: 4 })`. Call options override the defaults passed to the job's `super(...)`, which override the queue defaults. The same precedence applies to `addBulk([{ data, opts }])` and `upsertJobScheduler(id, repeat, data, opts?)`.

Declare an optional `resultSchema` for a job that returns a value. The decorator checks the processor signature at compile time. Submission, consumption and completion validate the original JSON values with Zod. Handlers receive a native BullMQ job typed with `z.input`, including on retries after `updateData()`. Direct BullMQ submissions through the queue bypass job-level producer validation and defaults. The Worker still validates their payloads.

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
