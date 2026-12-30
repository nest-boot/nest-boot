import { WorkspaceCreateInput } from '@nest-boot/auth';
import { RunAsSubmitter } from '@nest-boot/auth/queue';
import { BaseJob, Job } from '@nest-boot/queue';
import { toZodSchema } from '@nest-boot/validator';
import { z } from 'zod';

import { BulkQueue } from '@/app/common/queues/bulk.queue.js';

@Job(BulkQueue)
@RunAsSubmitter()
export class WorkspaceBulkCreateJob extends BaseJob {
  readonly payloadSchema = z.strictObject({
    items: z.array(toZodSchema(WorkspaceCreateInput).strict()).min(1).max(100),
  });
}
