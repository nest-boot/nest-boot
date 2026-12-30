import { LocalFilesystem } from '@mastra/core/workspace';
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
import { JobHistoryModule } from '@nest-boot/job-history';
import { JwtModule } from '@nest-boot/jwt';
import { LoggerModule } from '@nest-boot/logger';
import { type AnyMastraTool, MastraModule } from '@nest-boot/mastra';
import { MastraMcpModule } from '@nest-boot/mastra-mcp';
import { MetricsModule } from '@nest-boot/metrics';
import { QueueModule } from '@nest-boot/queue';
import { RequestContextModule } from '@nest-boot/request-context';
import { ScheduleModule } from '@nest-boot/schedule';
import { ValidatorModule } from '@nest-boot/validator';
import { Module } from '@nestjs/common';

import { AccountBulkModule } from '@/app/account-bulk/account-bulk.module.js';
import { AgentModule } from '@/app/agent/agent.module.js';
import { AgentSkillModule } from '@/app/agent-skill/agent-skill.module.js';
import { AttachmentModule } from '@/app/attachment/attachment.module.js';
import { authFeatures } from '@/app/common/constants/auth.constants.js';
import { createAuthOptions } from '@/app/common/utils/create-auth-options.util.js';
import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';
import { ArchiveIssueTool } from '@/app/issue/tools/archive-issue.tool.js';
import { CountIssuesTool } from '@/app/issue/tools/count-issues.tool.js';
import { CreateIssueTool } from '@/app/issue/tools/create-issue.tool.js';
import { CreateIssueRelationTool } from '@/app/issue/tools/create-issue-relation.tool.js';
import { GetIssueTool } from '@/app/issue/tools/get-issue.tool.js';
import { ListIssueAssigneesTool } from '@/app/issue/tools/list-issue-assignees.tool.js';
import { ListIssueLabelsTool } from '@/app/issue/tools/list-issue-labels.tool.js';
import { ListIssueRelationsTool } from '@/app/issue/tools/list-issue-relations.tool.js';
import { ListIssuesTool } from '@/app/issue/tools/list-issues.tool.js';
import { MoveIssueTool } from '@/app/issue/tools/move-issue.tool.js';
import { MoveSubIssueTool } from '@/app/issue/tools/move-sub-issue.tool.js';
import { UnarchiveIssueTool } from '@/app/issue/tools/unarchive-issue.tool.js';
import { UpdateIssueTool } from '@/app/issue/tools/update-issue.tool.js';
import { UpdateIssueRelationTool } from '@/app/issue/tools/update-issue-relation.tool.js';
import { IssueCommentModule } from '@/app/issue-comment/issue-comment.module.js';
import { CreateIssueCommentTool } from '@/app/issue-comment/tools/create-issue-comment.tool.js';
import { GetIssueCommentTool } from '@/app/issue-comment/tools/get-issue-comment.tool.js';
import { ListIssueCommentsTool } from '@/app/issue-comment/tools/list-issue-comments.tool.js';
import { UpdateIssueCommentTool } from '@/app/issue-comment/tools/update-issue-comment.tool.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { CreateIssueLabelTool } from '@/app/issue-label/tools/create-issue-label.tool.js';
import { GetIssueLabelTool } from '@/app/issue-label/tools/get-issue-label.tool.js';
import { UpdateIssueLabelTool } from '@/app/issue-label/tools/update-issue-label.tool.js';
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
import { ListProjectLabelsTool } from '@/app/project/tools/list-project-labels.tool.js';
import { ListProjectsTool } from '@/app/project/tools/list-projects.tool.js';
import { UnarchiveProjectTool } from '@/app/project/tools/unarchive-project.tool.js';
import { UpdateProjectTool } from '@/app/project/tools/update-project.tool.js';
import { ProjectCommentModule } from '@/app/project-comment/project-comment.module.js';
import { CreateProjectCommentTool } from '@/app/project-comment/tools/create-project-comment.tool.js';
import { GetProjectCommentTool } from '@/app/project-comment/tools/get-project-comment.tool.js';
import { ListProjectCommentsTool } from '@/app/project-comment/tools/list-project-comments.tool.js';
import { UpdateProjectCommentTool } from '@/app/project-comment/tools/update-project-comment.tool.js';
import { ProjectStatusModule } from '@/app/project-status/project-status.module.js';
import { ListProjectStatusesTool } from '@/app/project-status/tools/list-project-statuses.tool.js';
import { CreateFileTool } from '@/app/workspace-file/tools/create-file.tool.js';
import { GetFileTool } from '@/app/workspace-file/tools/get-file.tool.js';
import { ListFilesTool } from '@/app/workspace-file/tools/list-files.tool.js';
import { UpdateFileTool } from '@/app/workspace-file/tools/update-file.tool.js';
import { WorkspaceFileModule } from '@/app/workspace-file/workspace-file.module.js';

import { languages } from '../../i18n.js';

/** Root application composition module for the example server. */
@Module({
  imports: [
    ConfigModule,
    RequestContextModule,
    LoggerModule.forRoot(),
    DatabaseModule.forRoot({
      driver: PostgreSqlDriver,
      migrations: {
        snapshotOnMigrate: false,
        snapshotName: '.snapshot-postgres',
      },
    }),
    AuthModule.forRootAsync({
      features: authFeatures,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: createAuthOptions,
    }),
    FileModule.forRoot(),
    CustomViewModule.forFeature([WorkspaceFileConnection]),
    GraphQLModule.forRoot({
      path: '/api/graphql',
      autoSchemaFile: ConfigService.isProduction ? true : 'schema.gql',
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
    HealthCheckModule.forRoot({ path: '/api/health' }),
    I18nModule.forRoot({
      languages,
      namespaces: ['common', 'project'],
    }),
    JwtModule.forRoot(),
    MetricsModule.forRoot(),
    MastraModule.forRoot(),
    MastraMcpModule.forRootAsync({
      imports: [
        IssueCommentModule,
        ProjectCommentModule,
        IssueModule,
        IssueLabelModule,
        IssueStatusModule,
        ProjectModule,
        ProjectStatusModule,
        WorkspaceFileModule,
      ],
      inject: [
        CreateIssueCommentTool,
        CreateProjectCommentTool,
        GetIssueCommentTool,
        GetProjectCommentTool,
        ListIssueCommentsTool,
        ListProjectCommentsTool,
        UpdateIssueCommentTool,
        UpdateProjectCommentTool,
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
        CreateIssueLabelTool,
        GetIssueLabelTool,
        ListIssueLabelsTool,
        UpdateIssueLabelTool,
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
        skills: {
          files: new LocalFilesystem({
            basePath: './mastra/skills',
            readOnly: true,
          }),
        },
      }),
    }),
    QueueModule.forRoot(),
    JobHistoryModule.forRoot(),
    ScheduleModule.forRoot(),
    ValidatorModule.forRoot(),
    AccountBulkModule,
    FileMarkdownModule,
    IssueStatusModule,
    ProjectModule,
    IssueModule,
    IssueLabelModule,
    IssueCommentModule,
    ProjectCommentModule,
    AttachmentModule,
    AgentSkillModule,
    WorkspaceFileModule,
    AgentModule,
  ],
})
export class AppModule {}
