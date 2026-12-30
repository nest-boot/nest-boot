import type { JobPermission } from '@nest-boot/auth';
import { Job } from '@nest-boot/queue';

import { BaseBulkJob } from '@/app/common/base-bulk-job.js';
import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { bulkDataSchema } from '@/app/common/schemas/bulk-data.schema.js';

import { AgentSkill } from '../entities/agent-skill.entity.js';

@Job(BulkQueue)
export class AgentSkillBulkDeleteJob extends BaseBulkJob {
  readonly dataSchema = bulkDataSchema;
  permissions(): JobPermission[] {
    return [
      [AgentSkill, 'read'],
      [AgentSkill, 'delete'],
      [AgentSkill, 'manage', 'optional'],
    ];
  }
}
