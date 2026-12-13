# Installation, Module Wiring & Worker Processes

## Dependencies

```bash
pnpm add @nest-boot/queue @nest-boot/command @nest-boot/config @nest-boot/request-context bullmq zod
# Optional distributed cron/interval scheduling:
pnpm add @nest-boot/schedule
# Optional database job history & GraphQL queries:
pnpm add @nest-boot/job-history
```

## Module Registration

`QueueModule` resolves `REDIS_URL` and optional `QUEUE_PREFIX` automatically via `ConfigService`. Register `QueueModule.forRoot()` (or `QueueModule.forRoot(options)` / `forRootAsync(options)` when overriding `connection`, `prefix`, `defaultJobOptions`, or `healthCheck`) once in `AppModule`, and import static `QueueModule` directly in every domain module declaring a `BaseQueue` subclass (never call `.forRoot()` / `.forRootAsync()` in feature modules):

```ts
// src/app/notification/notification.module.ts
import { ConfigModule } from "@nest-boot/config";
import { QueueModule } from "@nest-boot/queue";
import { Module } from "@nestjs/common";

import { SendEmailJob } from "./jobs/send-email.job.js";
import { SendEmailProcessor } from "./processors/send-email.processor.js";
import { EmailQueue } from "./queues/email.queue.js";
import { EmailSubmissionService } from "./services/email-submission.service.js";
import { NotificationService } from "./services/notification.service.js";

@Module({
  imports: [ConfigModule, QueueModule],
  providers: [
    EmailQueue,
    SendEmailJob,
    SendEmailProcessor,
    EmailSubmissionService,
    NotificationService,
  ],
  exports: [SendEmailJob],
})
export class NotificationModule {}
```

Register `ScheduleModule.forRoot()` (or `ScheduleModule.forRootAsync(...)`) once in `AppModule` when any domain module declares `@Cron`, `@Interval`, or `@Schedule` providers (`SCHEDULE_QUEUE_PREFIX` overrides `QUEUE_PREFIX` for the `schedule` queue if set).

## Process Topologies & `nb queue start`

`src/cli.ts` (`await CommandFactory.run(AppModule)`) exposes `QueueStartCommand` under the space-separated path `nb queue start` (never `queue:start`):

- **Consume all registered queues (including `schedule`, `file`, and `job` when imported)**:
  ```bash
  pnpm exec nb queue start
  ```
- **Consume specific queues in dedicated worker pools**:
  ```bash
  pnpm exec nb queue start --queue email --queue schedule
  ```
- **Compiled deployment**:
  ```bash
  node dist/cli.js queue start --queue email --queue file --queue schedule
  ```

Passing an unknown `--queue` name or starting with zero matched `@Processor` providers throws immediately so misconfigured worker deployments fail fast. `SIGINT` and `SIGTERM` drain in-flight jobs gracefully.
