import { AuthModule } from '@nest-boot/auth';
import { ConfigModule } from '@nest-boot/config';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { MastraModule } from '@nest-boot/mastra';
import { RequestContextModule } from '@nest-boot/request-context';
import { Module } from '@nestjs/common';

import { AgentSkillModule } from '@/app/agent-skill/agent-skill.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { IssueCommentModule } from '@/app/issue-comment/issue-comment.module.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { IssueStatusModule } from '@/app/issue-status/issue-status.module.js';
import { ProjectModule } from '@/app/project/project.module.js';
import { ProjectCommentModule } from '@/app/project-comment/project-comment.module.js';
import { ProjectStatusModule } from '@/app/project-status/project-status.module.js';
import { TriageModule } from '@/app/triage/triage.module.js';
import { WorkspaceFileToolsModule } from '@/app/workspace-file-tools/workspace-file-tools.module.js';

import { MainAgent } from './agents/main.agent.js';
import { WritingAgent } from './agents/writing.agent.js';
import { AgentController } from './controllers/agent.controller.js';
import { WritingController } from './controllers/writing.controller.js';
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
    DatabaseModule,
    GraphQLConnectionModule,
    AuthModule,
    ConfigModule,
    MastraModule,
    RequestContextModule,
    AgentSkillModule,
    IssueCommentModule,
    ProjectCommentModule,
    IssueLabelModule,
    IssueModule,
    ProjectModule,
    ProjectStatusModule,
    IssueStatusModule,
    TriageModule,
    WorkspaceFileToolsModule,
  ],
  controllers: [AgentController, WritingController],
  providers: [
    AgentConversationRepository,
    AgentMessageRepository,
    AgentMemoryRepository,
    AgentConversationResolver,
    AgentMessageResolver,
    WritingAgent,
    MainAgent,
    AgentConversationService,
    WorkspaceMemoryService,
    MikroORMMemoryStorage,
  ],
})
export class AgentModule {}
