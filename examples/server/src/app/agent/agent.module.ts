import { Module } from '@nestjs/common';

import { AgentSkillModule } from '@/app/agent-skill/agent-skill.module.js';
import { CommentModule } from '@/app/comment/comment.module.js';
import { FileModule } from '@/app/file/file.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { ProjectModule } from '@/app/project/project.module.js';
import { WorkflowStateModule } from '@/app/workflow-state/workflow-state.module.js';

import { WorkspaceAgent } from './agents/workspace.agent.js';
import { AgentController } from './controllers/agent.controller.js';
import { AgentThreadService } from './services/agent-thread.service.js';
import { WorkspaceMemoryService } from './services/workspace-memory.service.js';
import { WorkspaceToolsService } from './services/workspace-tools.service.js';

@Module({
  imports: [
    AgentSkillModule,
    CommentModule,
    FileModule,
    IssueLabelModule,
    IssueModule,
    ProjectModule,
    WorkflowStateModule,
  ],
  controllers: [AgentController],
  providers: [
    WorkspaceAgent,
    WorkspaceToolsService,
    AgentThreadService,
    WorkspaceMemoryService,
    ...Object.values(WorkspaceToolsService.registrations),
  ],
})
export class AgentModule {}
