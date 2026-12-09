import { AuthModule } from '@nest-boot/auth';
import { ConfigModule } from '@nest-boot/config';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { MastraModule } from '@nest-boot/mastra';
import { RequestContextModule } from '@nest-boot/request-context';
import { Module } from '@nestjs/common';

import { AgentSkillModule } from '@/app/agent-skill/agent-skill.module.js';
import { CommentModule } from '@/app/comment/comment.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { IssueStatusModule } from '@/app/issue-status/issue-status.module.js';
import { ProjectModule } from '@/app/project/project.module.js';
import { ProjectLabelModule } from '@/app/project-label/project-label.module.js';
import { ProjectStatusModule } from '@/app/project-status/project-status.module.js';
import { WorkspaceFileToolsModule } from '@/app/workspace-file-tools/workspace-file-tools.module.js';

import { WorkspaceAgent } from './agents/workspace.agent.js';
import { AgentController } from './controllers/agent.controller.js';
import { AgentConversationRepository } from './repositories/agent-conversation.repository.js';
import { AgentMemoryRepository } from './repositories/agent-memory.repository.js';
import { AgentMessageRepository } from './repositories/agent-message.repository.js';
import { AgentConversationResolver } from './resolvers/agent-conversation.resolver.js';
import { AgentMessageResolver } from './resolvers/agent-message.resolver.js';
import { AgentConversationService } from './services/agent-conversation.service.js';
import { WorkspaceMemoryService } from './services/workspace-memory.service.js';
import { MikroORMMemoryStorage } from './storage/mikro-orm-memory-storage.js';

@Module({
  imports: [
    DatabaseModule.forFeature({
      repositories: [
        AgentConversationRepository,
        AgentMessageRepository,
        AgentMemoryRepository,
      ],
    }),
    AuthModule,
    ConfigModule,
    GraphQLConnectionModule,
    MastraModule,
    RequestContextModule,
    AgentSkillModule,
    CommentModule,
    IssueLabelModule,
    IssueModule,
    ProjectModule,
    ProjectLabelModule,
    ProjectStatusModule,
    IssueStatusModule,
    WorkspaceFileToolsModule,
  ],
  controllers: [AgentController],
  providers: [
    AgentConversationResolver,
    AgentMessageResolver,
    WorkspaceAgent,
    AgentConversationService,
    WorkspaceMemoryService,
    MikroORMMemoryStorage,
  ],
})
export class AgentModule {}
