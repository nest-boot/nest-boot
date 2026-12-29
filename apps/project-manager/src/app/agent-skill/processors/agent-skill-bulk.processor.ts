import { type JobExecution, Processor } from '@nest-boot/queue';

import { AgentSkillBulkJob } from '../jobs/agent-skill-bulk.job.js';
import { AgentSkillBulkService } from '../services/agent-skill-bulk.service.js';

@Processor(AgentSkillBulkJob)
export class AgentSkillBulkProcessor {
  constructor(private readonly agentSkillBulkService: AgentSkillBulkService) {}
  async process(job: JobExecution<typeof AgentSkillBulkJob>) {
    await this.agentSkillBulkService.execute(job);
  }
}
