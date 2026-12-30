import { type JobExecution, Processor } from '@nest-boot/queue';

import { AgentSkillBulkDeleteJob } from '../jobs/agent-skill-bulk-delete.job.js';
import { AgentSkillBulkService } from '../services/agent-skill-bulk.service.js';

@Processor(AgentSkillBulkDeleteJob)
export class AgentSkillBulkDeleteProcessor {
  constructor(private readonly agentSkillBulkService: AgentSkillBulkService) {}
  async process(job: JobExecution<typeof AgentSkillBulkDeleteJob>) {
    await this.agentSkillBulkService.execute(job);
  }
}
