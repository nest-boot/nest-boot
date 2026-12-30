import { getAuthAbility, Workspace } from '@nest-boot/auth';
import type { JobContext } from '@nest-boot/queue';
import { RequestContext } from '@nest-boot/request-context';
import { Injectable } from '@nestjs/common';

import { BulkService } from '@/app/common/services/bulk.service.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import { AgentSkillConnection } from '../dtos/agent-skill.connection.js';
import type { AgentSkillBulkArgs } from '../dtos/agent-skill-bulk.args.js';
import { AgentSkill } from '../entities/agent-skill.entity.js';
import { AgentSkillBulkDeleteJob } from '../jobs/agent-skill-bulk-delete.job.js';
import { AgentSkillService } from './agent-skill.service.js';

@Injectable()
export class AgentSkillBulkService {
  constructor(
    private readonly bulkService: BulkService,
    private readonly agentSkillBulkDeleteJob: AgentSkillBulkDeleteJob,
    private readonly agentSkillService: AgentSkillService,
  ) {}

  async submit(workspace: Workspace | null, args: AgentSkillBulkArgs) {
    getAuthAbility().authorizeUnrestricted('write', AgentSkill);
    requireWorkspace(workspace);
    return await this.bulkService.submit(this.agentSkillBulkDeleteJob, args, {
      connection: AgentSkillConnection,
    });
  }

  async execute(job: JobContext<typeof AgentSkillBulkDeleteJob>) {
    const shared = getAuthAbility().canUnrestricted('manage', AgentSkill);
    const workspace = RequestContext.getOrThrow(Workspace);
    await this.bulkService.execute(job, AgentSkillConnection, (criteria) => ({
      count: () => this.agentSkillService.count(workspace, criteria),
      page: (page) =>
        this.agentSkillService.list(workspace, { ...criteria, ...page }),
      eligible: (skill) => shared || !!skill.member,
      apply: (id) => this.agentSkillService.delete(workspace, id),
    }));
  }
}
