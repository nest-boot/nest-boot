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
  readonly dataSchema = z.object({ to: z.email() });

  constructor(configService: ConfigService) {
    super({ attempts: configService.getNumber("EMAIL_ATTEMPTS", 3) });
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
      recipients.map((to) => ({ data: { to } })),
    );
  }
}
```

For ordinary jobs, options passed to `add(data, opts)` or to each item in `addBulk([{ data, opts }])` override the job's `super(...)` defaults, which override the queue's `defaultJobOptions`. For example, `sendEmailJob.add({ to }, { attempts: 4 })` overrides a job default of three attempts for that submission.

Unless you supply a `jobId`, `add` and `addBulk` generate a distinct UUID v7 for each job. BullMQ manages the execution IDs of scheduled jobs.

Declare recurring work with `@Cron` or `@Interval` from `@nest-boot/schedule`. A scheduler can call `job.add(data)` when it fires. See the `nest-boot-schedule` skill.

Declare `resultSchema` for jobs that return a value. `JobExecution<typeof MyJob>` infers both schemas’ input types. For an explicit return type, use `Promise<z.input<MyJob["resultSchema"]>>` to keep it in sync. Submission, consumption and completion validate the original JSON values with Zod. Handlers receive a native BullMQ job typed with `z.input`, including on retries after `updateData()`. Use the job provider for submissions and the queue for operations such as `getJob` and `getDelayed`.
