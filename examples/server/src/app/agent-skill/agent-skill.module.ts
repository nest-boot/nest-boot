import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { AgentSkill } from './entities/agent-skill.entity.js';
import { AgentSkillResolver } from './resolvers/agent-skill.resolver.js';
import { WorkspaceAgentSkillsResolver } from './resolvers/workspace-agent-skills.resolver.js';
import { WorkspaceMemberAgentSkillsResolver } from './resolvers/workspace-member-agent-skills.resolver.js';
import { AgentSkillService } from './services/agent-skill.service.js';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature({ entities: [AgentSkill] }),
    AuthModule,
    GraphQLConnectionModule,
  ],
  providers: [
    AgentSkillService,
    AgentSkillResolver,
    WorkspaceAgentSkillsResolver,
    WorkspaceMemberAgentSkillsResolver,
  ],
  exports: [AgentSkillService],
})
export class AgentSkillModule {}
