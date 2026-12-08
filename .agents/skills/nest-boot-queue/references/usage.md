# Typed `BaseQueue`, `BaseProcessor` & `@Cron` Schedulers

## 1. Declare the Queue (`queues/<stem>.queue.ts`)

`@Queue()` strips a trailing `Queue` suffix and converts the class name to `kebab-case` (`EmailDeliveryQueue` -> `"email-delivery"`), or accepts an explicit `@Queue("email-delivery")` name:

```ts
import { BaseQueue, Queue } from "@nest-boot/queue";
import { z } from "zod";

@Queue()
export class EmailDeliveryQueue extends BaseQueue {
  readonly jobSchemas = {
    "send-welcome": {
      data: z.object({
        workspaceId: z.uuid(),
        recipientEmail: z.email(),
      }),
      result: z.object({
        messageId: z.string().min(1),
      }),
    },
    "purge-bounces": {
      data: z.object({
        cutoffIso: z.iso.datetime(),
      }),
    },
  };
}
```

- Keep `jobSchemas` as a concrete property literal so `Job<EmailDeliveryQueue, "send-welcome">` and `JobResult<EmailDeliveryQueue, "send-welcome">` infer exact types.
- Because `@nest-boot/queue` validates with `parseAsync` and discards the transformed value (`z.input` typing), keep payload schemas plain JSON-serializable primitives rather than relying on `.default(...)`, `.transform(...)`, or `z.coerce.date()`.

## 2. Declare the Processor (`processors/<stem>.processor.ts`)

Name the processor `${QueuePrefix}Processor` (`nest-boot/queue-processor-name`) and delegate persistence to Services:

```ts
import { BaseProcessor, type Job, Processor } from "@nest-boot/queue";

import { EmailDeliveryQueue } from "../queues/email-delivery.queue.js";
import { NotificationService } from "../services/notification.service.js";

@Processor(EmailDeliveryQueue)
export class EmailDeliveryProcessor extends BaseProcessor {
  constructor(private readonly notificationService: NotificationService) {
    super({ concurrency: 5 });
  }

  async processSendWelcome(
    job: Job<EmailDeliveryQueue, "send-welcome">,
    _token?: string,
    signal?: AbortSignal,
  ) {
    const messageId = await this.notificationService.deliverWelcomeEmail(
      job.data,
      signal,
    );
    return { messageId };
  }

  async processPurgeBounces(
    job: Job<EmailDeliveryQueue, "purge-bounces">,
  ): Promise<void> {
    await this.notificationService.purgeBounces(new Date(job.data.cutoffIso));
  }
}
```

## 3. Enqueue Jobs from Services

Inject `EmailDeliveryQueue` directly by class token:

```ts
await this.emailDeliveryQueue.add("send-welcome", {
  workspaceId: workspace.id,
  recipientEmail: inviteeEmail,
});
```

## 4. Distributed Cron & Interval Schedulers (`schedulers/<stem>.scheduler.ts`)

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
