# Installation, Module Wiring & Worker Processes

## Dependencies

```bash
pnpm add @nest-boot/queue @nest-boot/command @nest-boot/config @nest-boot/health-check @nest-boot/logger @nest-boot/middleware @nest-boot/redis @nest-boot/request-context zod
pnpm add -D vite@^8.3.8
```

## Module Registration

`QueueModule` reads `REDIS_URL` and `QUEUE_PREFIX` from configuration. Override shared options (including `url` or `connection`) at startup. For in-process tests without an external Redis server, install `js-redis-server` as a dev dependency, set `REDIS_URL=memory://` (or `QueueModule.forRoot({ url: "memory://" })`), and start consumers in-process via `await app.get(QueueManager).start()`. Separate OS worker processes (`nb queue start`) require a network `redis://` URL.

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

## Process Topologies & `nb queue start`

Use `await CommandFactory.run(AppModule)` in [`src/cli.ts`](../../nest-boot-module-design/references/v8-usage.md). During development, `nb` loads the source with Vite. With `nestBoot()`, `pnpm build` emits `dist/cli.js` for production workers.

- **Consume all registered queues (including `schedule`, `file`, and `job` when imported)**:
  ```bash
  pnpm exec nb queue start
  ```
- **Consume specific queues in dedicated worker pools**:
  ```bash
  pnpm exec nb queue start --queue email
  ```
- **Compiled deployment**:
  ```bash
  NODE_ENV=production node dist/cli.js queue start --queue email --queue file
  ```

Passing an unknown `--queue` name or starting with zero matched `@Processor` providers throws immediately so misconfigured worker deployments fail fast. `SIGINT` and `SIGTERM` drain in-flight jobs gracefully.
