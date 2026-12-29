import { AuthModule } from '@nest-boot/auth';
import { CustomViewModule } from '@nest-boot/custom-view';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { JobHistoryModule } from '@nest-boot/job-history';
import { Module } from '@nestjs/common';

import { CommonModule } from '@/app/common/common.module.js';

import { AgentSkillConnection } from './dtos/agent-skill.connection.js';
import { AgentSkillBulkJob } from './jobs/agent-skill-bulk.job.js';
import { AgentSkillBulkProcessor } from './processors/agent-skill-bulk.processor.js';
import { AgentSkillRepository } from './repositories/agent-skill.repository.js';
import { AgentSkillResolver } from './resolvers/agent-skill.resolver.js';
import { AgentSkillBulkResolver } from './resolvers/agent-skill-bulk.resolver.js';
import { WorkspaceAgentSkillsResolver } from './resolvers/workspace-agent-skills.resolver.js';
import { WorkspaceMemberAgentSkillsResolver } from './resolvers/workspace-member-agent-skills.resolver.js';
import { AgentSkillService } from './services/agent-skill.service.js';
import { AgentSkillBulkService } from './services/agent-skill-bulk.service.js';

@Module({
  imports: [
    CommonModule,
    JobHistoryModule.forFeature([AgentSkillBulkJob]),
    DatabaseModule,
    AuthModule,
    GraphQLConnectionModule,
    CustomViewModule.forFeature([AgentSkillConnection]),
  ],
  providers: [
    AgentSkillBulkJob,
    AgentSkillBulkService,
    AgentSkillBulkResolver,
    AgentSkillBulkProcessor,
    AgentSkillRepository,
    AgentSkillService,
    AgentSkillResolver,
    WorkspaceAgentSkillsResolver,
    WorkspaceMemberAgentSkillsResolver,
  ],
  exports: [AgentSkillService],
})
export class AgentSkillModule {}
