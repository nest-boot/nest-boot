import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { AuthModule } from '@nest-boot/auth';
import { ConfigModule, ConfigService } from '@nest-boot/config';
import { CustomViewModule } from '@nest-boot/custom-view';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule, WorkspaceFileConnection } from '@nest-boot/file';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLLoggerModule } from '@nest-boot/graphql-logger';
import { GraphQLRateLimitModule } from '@nest-boot/graphql-rate-limit';
import { HealthCheckModule } from '@nest-boot/health-check';
import { I18nModule } from '@nest-boot/i18n';
import { JwtModule } from '@nest-boot/jwt';
import { LoggerModule } from '@nest-boot/logger';
import { type AnyMastraTool, MastraModule } from '@nest-boot/mastra';
import { MastraMcpModule } from '@nest-boot/mastra-mcp';
import { MetricsModule } from '@nest-boot/metrics';
import { QueueModule } from '@nest-boot/queue';
import { ReplCommand } from '@nest-boot/repl';
import { RequestContextModule } from '@nest-boot/request-context';
import { ScheduleModule } from '@nest-boot/schedule';
import { ValidatorModule } from '@nest-boot/validator';
import { Module } from '@nestjs/common';

import { AgentModule } from '@/app/agent/agent.module.js';
import { AgentSkillModule } from '@/app/agent-skill/agent-skill.module.js';
import { CommentModule } from '@/app/comment/comment.module.js';
import { CreateCommentTool } from '@/app/comment/tools/create-comment.tool.js';
import { GetCommentTool } from '@/app/comment/tools/get-comment.tool.js';
import { ListCommentsTool } from '@/app/comment/tools/list-comments.tool.js';
import { UpdateCommentTool } from '@/app/comment/tools/update-comment.tool.js';
import { createAuthOptions } from '@/app/common/utils/create-auth-options.util.js';
import { createSessionContext } from '@/app/common/utils/create-session-context.util.js';
import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { ArchiveIssueTool } from '@/app/issue/tools/archive-issue.tool.js';
import { CountIssuesTool } from '@/app/issue/tools/count-issues.tool.js';
import { CreateIssueTool } from '@/app/issue/tools/create-issue.tool.js';
import { CreateIssueRelationTool } from '@/app/issue/tools/create-issue-relation.tool.js';
import { GetIssueTool } from '@/app/issue/tools/get-issue.tool.js';
import { ListIssueAssigneesTool } from '@/app/issue/tools/list-issue-assignees.tool.js';
import { ListIssueRelationsTool } from '@/app/issue/tools/list-issue-relations.tool.js';
import { ListIssuesTool } from '@/app/issue/tools/list-issues.tool.js';
import { MoveIssueTool } from '@/app/issue/tools/move-issue.tool.js';
import { MoveSubIssueTool } from '@/app/issue/tools/move-sub-issue.tool.js';
import { UnarchiveIssueTool } from '@/app/issue/tools/unarchive-issue.tool.js';
import { UpdateIssueTool } from '@/app/issue/tools/update-issue.tool.js';
import { UpdateIssueRelationTool } from '@/app/issue/tools/update-issue-relation.tool.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { CreateLabelTool } from '@/app/issue-label/tools/create-label.tool.js';
import { GetLabelTool } from '@/app/issue-label/tools/get-label.tool.js';
import { ListLabelsTool } from '@/app/issue-label/tools/list-labels.tool.js';
import { SetIssueLabelsTool } from '@/app/issue-label/tools/set-issue-labels.tool.js';
import { UpdateLabelTool } from '@/app/issue-label/tools/update-label.tool.js';
import { IssueStatusModule } from '@/app/issue-status/issue-status.module.js';
import { CreateIssueStatusTool } from '@/app/issue-status/tools/create-issue-status.tool.js';
import { ListIssueStatusesTool } from '@/app/issue-status/tools/list-issue-statuses.tool.js';
import { MoveIssueStatusTool } from '@/app/issue-status/tools/move-issue-status.tool.js';
import { UpdateIssueStatusTool } from '@/app/issue-status/tools/update-issue-status.tool.js';
import { ProjectModule } from '@/app/project/project.module.js';
import { ArchiveProjectTool } from '@/app/project/tools/archive-project.tool.js';
import { CountProjectsTool } from '@/app/project/tools/count-projects.tool.js';
import { CreateProjectTool } from '@/app/project/tools/create-project.tool.js';
import { GetProjectTool } from '@/app/project/tools/get-project.tool.js';
import { ListProjectsTool } from '@/app/project/tools/list-projects.tool.js';
import { UnarchiveProjectTool } from '@/app/project/tools/unarchive-project.tool.js';
import { UpdateProjectTool } from '@/app/project/tools/update-project.tool.js';
import { ProjectLabelModule } from '@/app/project-label/project-label.module.js';
import { ListProjectLabelsTool } from '@/app/project-label/tools/list-project-labels.tool.js';
import { SetProjectLabelsTool } from '@/app/project-label/tools/set-project-labels.tool.js';
import { ProjectStatusModule } from '@/app/project-status/project-status.module.js';
import { ListProjectStatusesTool } from '@/app/project-status/tools/list-project-statuses.tool.js';
import { CreateFileTool } from '@/app/workspace-file-tools/tools/create-file.tool.js';
import { GetFileTool } from '@/app/workspace-file-tools/tools/get-file.tool.js';
import { ListFilesTool } from '@/app/workspace-file-tools/tools/list-files.tool.js';
import { UpdateFileTool } from '@/app/workspace-file-tools/tools/update-file.tool.js';
import { WorkspaceFileToolsModule } from '@/app/workspace-file-tools/workspace-file-tools.module.js';

import { backend, i18nOptions } from '../../i18n.js';

/** Root application composition module for the example server. */
@Module({
  imports: [
    ConfigModule,
    RequestContextModule,
    LoggerModule.forRoot(),
    DatabaseModule.forRoot({
      driver: PostgreSqlDriver,
      migrations: { snapshotOnMigrate: false },
      session: createSessionContext,
    }),
    AuthModule.forRootAsync({
      features: {
        workspace: true,
        oauthProvider: true,
        admin: true,
        apiKey: { enabled: true, user: true, workspace: true, system: true },
      },
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: createAuthOptions,
    }),
    FileModule.forRoot(),
    CustomViewModule.forFeature([WorkspaceFileConnection]),
    GraphQLModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get('NODE_ENV') === 'production' ? { autoSchemaFile: true } : {},
    }),
    GraphQLLoggerModule.forRoot(),
    GraphQLRateLimitModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get('NODE_ENV') === 'testing'
          ? { maximumAvailable: 100_000 }
          : {},
    }),
    HealthCheckModule.forRoot(),
    I18nModule.forRoot({
      ...i18nOptions,
      plugins: [backend],
      preload: i18nOptions.supportedLngs,
      ns: ['common', 'project'],
    }),
    JwtModule.forRoot(),
    MetricsModule.forRoot(),
    MastraModule.forRoot(),
    MastraMcpModule.forRootAsync({
      imports: [
        CommentModule,
        IssueModule,
        IssueLabelModule,
        IssueStatusModule,
        ProjectModule,
        ProjectLabelModule,
        ProjectStatusModule,
        WorkspaceFileToolsModule,
      ],
      inject: [
        CreateCommentTool,
        GetCommentTool,
        ListCommentsTool,
        UpdateCommentTool,
        ArchiveIssueTool,
        CountIssuesTool,
        CreateIssueTool,
        CreateIssueRelationTool,
        GetIssueTool,
        ListIssueAssigneesTool,
        ListIssueRelationsTool,
        ListIssuesTool,
        MoveIssueTool,
        MoveSubIssueTool,
        UnarchiveIssueTool,
        UpdateIssueTool,
        UpdateIssueRelationTool,
        CreateLabelTool,
        GetLabelTool,
        ListLabelsTool,
        SetIssueLabelsTool,
        UpdateLabelTool,
        CreateIssueStatusTool,
        ListIssueStatusesTool,
        MoveIssueStatusTool,
        UpdateIssueStatusTool,
        ArchiveProjectTool,
        CountProjectsTool,
        CreateProjectTool,
        GetProjectTool,
        ListProjectsTool,
        UnarchiveProjectTool,
        UpdateProjectTool,
        ListProjectLabelsTool,
        SetProjectLabelsTool,
        ListProjectStatusesTool,
        CreateFileTool,
        GetFileTool,
        ListFilesTool,
        UpdateFileTool,
      ],
      useFactory: (...tools: AnyMastraTool[]) => ({
        id: 'workspace',
        name: 'Workspace',
        version: '1.0.0',
        legacy: 'stateless',
        tools,
      }),
    }),
    QueueModule.forRoot(),
    ScheduleModule.forRoot(),
    ValidatorModule.forRoot(),
    FileMarkdownModule,
    IssueStatusModule,
    ProjectModule,
    ProjectLabelModule,
    IssueModule,
    IssueLabelModule,
    CommentModule,
    AgentSkillModule,
    AgentModule,
  ],
  providers: [ReplCommand],
})
export class AppModule {}
