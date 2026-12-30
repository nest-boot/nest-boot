import { getAuthAbility, type Workspace } from '@nest-boot/auth';
import type { JobExecution } from '@nest-boot/queue';
import { Injectable } from '@nestjs/common';

import {
  type BulkPermission,
  BulkService,
} from '@/app/common/services/bulk.service.js';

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
    const permissions: BulkPermission[] = [
      [AgentSkill, 'read'],
      [AgentSkill, 'delete'],
    ];
    if (getAuthAbility().canUnrestricted('manage', AgentSkill)) {
      permissions.push([AgentSkill, 'manage']);
    }
    return await this.bulkService.submit(
      this.agentSkillBulkDeleteJob,
      workspace,
      args,
      {
        connection: AgentSkillConnection,
        permissions,
      },
    );
  }

  async execute(job: JobExecution<typeof AgentSkillBulkDeleteJob>) {
    const shared = job.data.grants.some(
      ({ operation }) => operation === 'manage',
    );
    await this.bulkService.execute(
      job,
      AgentSkillConnection,
      [AgentSkill],
      (workspace, criteria) => ({
        count: () => this.agentSkillService.count(workspace, criteria),
        page: (page) =>
          this.agentSkillService.list(workspace, { ...criteria, ...page }),
        eligible: (skill) => shared || !!skill.member,
        apply: (id) => this.agentSkillService.delete(workspace, id),
      }),
    );
  }
}
