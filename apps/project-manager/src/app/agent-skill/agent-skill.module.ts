import { AuthModule } from '@nest-boot/auth';
import { CustomViewModule } from '@nest-boot/custom-view';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { AgentSkillConnection } from './dtos/agent-skill.connection.js';
import { AgentSkillRepository } from './repositories/agent-skill.repository.js';
import { AgentSkillResolver } from './resolvers/agent-skill.resolver.js';
import { WorkspaceAgentSkillsResolver } from './resolvers/workspace-agent-skills.resolver.js';
import { WorkspaceMemberAgentSkillsResolver } from './resolvers/workspace-member-agent-skills.resolver.js';
import { AgentSkillService } from './services/agent-skill.service.js';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    GraphQLConnectionModule,
    CustomViewModule.forFeature([AgentSkillConnection]),
  ],
  providers: [
    AgentSkillRepository,
    AgentSkillService,
    AgentSkillResolver,
    WorkspaceAgentSkillsResolver,
    WorkspaceMemberAgentSkillsResolver,
  ],
  exports: [AgentSkillService],
})
export class AgentSkillModule {}
