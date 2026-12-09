import { AuthModule } from '@nest-boot/auth';
import { ConfigModule } from '@nest-boot/config';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule } from '@nest-boot/file';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { MastraModule } from '@nest-boot/mastra';
import { RequestContextModule } from '@nest-boot/request-context';
import { Module } from '@nestjs/common';

import { AgentSkillModule } from '@/app/agent-skill/agent-skill.module.js';
import { CommentModule } from '@/app/comment/comment.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { ProjectModule } from '@/app/project/project.module.js';
import { WorkflowStateModule } from '@/app/workflow-state/workflow-state.module.js';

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
import { ArchiveIssueTool } from './tools/archive-issue.tool.js';
import { ArchiveProjectTool } from './tools/archive-project.tool.js';
import { CountIssuesTool } from './tools/count-issues.tool.js';
import { CountProjectsTool } from './tools/count-projects.tool.js';
import { CreateCommentTool } from './tools/create-comment.tool.js';
import { CreateFileTool } from './tools/create-file.tool.js';
import { CreateIssueTool } from './tools/create-issue.tool.js';
import { CreateIssueRelationTool } from './tools/create-issue-relation.tool.js';
import { CreateLabelTool } from './tools/create-label.tool.js';
import { CreateProjectTool } from './tools/create-project.tool.js';
import { CreateWorkflowStateTool } from './tools/create-workflow-state.tool.js';
import { DeleteCommentTool } from './tools/delete-comment.tool.js';
import { DeleteFileTool } from './tools/delete-file.tool.js';
import { DeleteIssueTool } from './tools/delete-issue.tool.js';
import { DeleteIssueRelationTool } from './tools/delete-issue-relation.tool.js';
import { DeleteLabelTool } from './tools/delete-label.tool.js';
import { DeleteProjectTool } from './tools/delete-project.tool.js';
import { GetCommentTool } from './tools/get-comment.tool.js';
import { GetFileTool } from './tools/get-file.tool.js';
import { GetIssueTool } from './tools/get-issue.tool.js';
import { GetLabelTool } from './tools/get-label.tool.js';
import { GetProjectTool } from './tools/get-project.tool.js';
import { ListCommentsTool } from './tools/list-comments.tool.js';
import { ListFilesTool } from './tools/list-files.tool.js';
import { ListIssueAssigneesTool } from './tools/list-issue-assignees.tool.js';
import { ListIssueRelationsTool } from './tools/list-issue-relations.tool.js';
import { ListIssuesTool } from './tools/list-issues.tool.js';
import { ListLabelsTool } from './tools/list-labels.tool.js';
import { ListProjectsTool } from './tools/list-projects.tool.js';
import { ListWorkflowStatesTool } from './tools/list-workflow-states.tool.js';
import { MoveIssueTool } from './tools/move-issue.tool.js';
import { MoveSubIssueTool } from './tools/move-sub-issue.tool.js';
import { MoveWorkflowStateTool } from './tools/move-workflow-state.tool.js';
import { SetIssueLabelsTool } from './tools/set-issue-labels.tool.js';
import { UnarchiveIssueTool } from './tools/unarchive-issue.tool.js';
import { UnarchiveProjectTool } from './tools/unarchive-project.tool.js';
import { UpdateCommentTool } from './tools/update-comment.tool.js';
import { UpdateFileTool } from './tools/update-file.tool.js';
import { UpdateIssueTool } from './tools/update-issue.tool.js';
import { UpdateIssueRelationTool } from './tools/update-issue-relation.tool.js';
import { UpdateLabelTool } from './tools/update-label.tool.js';
import { UpdateProjectTool } from './tools/update-project.tool.js';
import { UpdateWorkflowStateTool } from './tools/update-workflow-state.tool.js';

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
    FileModule,
    GraphQLConnectionModule,
    MastraModule,
    RequestContextModule,
    AgentSkillModule,
    CommentModule,
    IssueLabelModule,
    IssueModule,
    ProjectModule,
    WorkflowStateModule,
  ],
  controllers: [AgentController],
  providers: [
    AgentConversationResolver,
    AgentMessageResolver,
    WorkspaceAgent,
    AgentConversationService,
    WorkspaceMemoryService,
    MikroORMMemoryStorage,
    ArchiveIssueTool,
    ArchiveProjectTool,
    CountIssuesTool,
    CountProjectsTool,
    CreateCommentTool,
    CreateFileTool,
    CreateIssueTool,
    CreateIssueRelationTool,
    CreateLabelTool,
    CreateProjectTool,
    CreateWorkflowStateTool,
    DeleteCommentTool,
    DeleteFileTool,
    DeleteIssueTool,
    DeleteIssueRelationTool,
    DeleteLabelTool,
    DeleteProjectTool,
    GetCommentTool,
    GetFileTool,
    GetIssueTool,
    GetLabelTool,
    GetProjectTool,
    ListCommentsTool,
    ListFilesTool,
    ListIssueAssigneesTool,
    ListIssueRelationsTool,
    ListIssuesTool,
    ListLabelsTool,
    ListProjectsTool,
    ListWorkflowStatesTool,
    MoveIssueTool,
    MoveSubIssueTool,
    MoveWorkflowStateTool,
    SetIssueLabelsTool,
    UnarchiveIssueTool,
    UnarchiveProjectTool,
    UpdateCommentTool,
    UpdateFileTool,
    UpdateIssueTool,
    UpdateIssueRelationTool,
    UpdateLabelTool,
    UpdateProjectTool,
    UpdateWorkflowStateTool,
  ],
})
export class AgentModule {}
