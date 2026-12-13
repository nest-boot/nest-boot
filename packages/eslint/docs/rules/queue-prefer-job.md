# nest-boot/queue-prefer-job

📝 Require submitting queue work through typed job providers.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Use the injected job provider for `add`, `addBulk`, and `upsertJobScheduler` so the job's payload schema and defaults apply. The rule checks direct method calls, including calls through a queue subclass, `job.queue`, or a narrowed type such as `Pick<Queue, "add">`. Reading a method in a test assertion is allowed. Queue management methods such as `getJob` and `getDelayed` remain available.

## Examples

### Incorrect

```ts
import type { Queue } from "bullmq";

async function generate(reportQueue: Queue, workspaceId: string) {
  await reportQueue.add("generate", { workspaceId });
}
```

### Correct

```ts
import type { Queue } from "bullmq";

import type { GenerateReportJob } from "./jobs/generate-report.job.js";

async function generate(
  generateReportJob: GenerateReportJob,
  workspaceId: string,
) {
  return generateReportJob.add({ workspaceId });
}

async function find(reportQueue: Queue, id: string) {
  return reportQueue.getJob(id);
}
```
