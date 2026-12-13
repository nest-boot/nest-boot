# nest-boot/queue-processor-name

📝 Require a processor class name to match its declared job class.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Requires queue consumer classes decorated with `@Processor(SomeJob)` to be named `<Name>Processor` (stripping any trailing `Job` suffix from the job class name before appending `Processor`).

## Examples

### Incorrect

```ts
import { type JobExecution, Processor } from "@nest-boot/queue";

import { SendEmailJob } from "../jobs/send-email.job.js";
import { NotificationService } from "../services/notification.service.js";

@Processor(SendEmailJob)
export class SmsProcessor {
  constructor(private readonly notificationService: NotificationService) {}

  async process(job: JobExecution<typeof SendEmailJob>): Promise<void> {
    await this.notificationService.deliverEmail(job.data.to);
  }
}
```

### Correct

```ts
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
