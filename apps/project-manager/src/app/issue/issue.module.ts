import { AuthModule } from '@nest-boot/auth';
import { CustomFieldModule } from '@nest-boot/custom-field';
import { CustomViewModule } from '@nest-boot/custom-view';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule } from '@nest-boot/file';
import { GraphQLModule } from '@nest-boot/graphql';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { HistoryModule } from '@nest-boot/history';
import { JobHistoryModule } from '@nest-boot/job-history';
import { ScheduleModule } from '@nest-boot/schedule';
import { Module } from '@nestjs/common';

import { IssueAttachmentRepository } from '@/app/attachment/repositories/issue-attachment.repository.js';
import { CommonModule } from '@/app/common/common.module.js';
import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { IssueLabelModule } from '@/app/issue-label/issue-label.module.js';
import { IssueLifecycleModule } from '@/app/issue-lifecycle/issue-lifecycle.module.js';
import { IssueStatusModule } from '@/app/issue-status/issue-status.module.js';
import { ProjectModule } from '@/app/project/project.module.js';

import { IssueConnection } from './dtos/issue.connection.js';
import { TriageConnection } from './dtos/triage.connection.js';
import { Issue } from './entities/issue.entity.js';
import { IssueDescriptionFile } from './entities/issue-description-file.entity.js';
import { IssueHistory } from './entities/issue-history.entity.js';
import { IssueEstimationType } from './enums/issue-estimation-type.enum.js';
import { IssueRelationType } from './enums/issue-relation-type.enum.js';
import { IssueSuggestionMode } from './enums/issue-suggestion-mode.enum.js';
import { IssueSuggestionReferenceType } from './enums/issue-suggestion-reference-type.enum.js';
import { IssueSuggestionStatus } from './enums/issue-suggestion-status.enum.js';
import { IssueSuggestionType } from './enums/issue-suggestion-type.enum.js';
import { IssueTriageAction } from './enums/issue-triage-action.enum.js';
import { IssueTriageView } from './enums/issue-triage-view.enum.js';
import { IssueBulkJob } from './jobs/issue-bulk.job.js';
import { IssueBulkArchiveJob } from './jobs/issue-bulk-archive.job.js';
import { IssueBulkDeleteJob } from './jobs/issue-bulk-delete.job.js';
import { IssueBulkUnarchiveJob } from './jobs/issue-bulk-unarchive.job.js';
import { IssueBulkUpdateJob } from './jobs/issue-bulk-update.job.js';
import { IssueBulkProcessor } from './processors/issue-bulk.processor.js';
import { IssueBulkArchiveProcessor } from './processors/issue-bulk-archive.processor.js';
import { IssueBulkDeleteProcessor } from './processors/issue-bulk-delete.processor.js';
import { IssueBulkUnarchiveProcessor } from './processors/issue-bulk-unarchive.processor.js';
import { IssueBulkUpdateProcessor } from './processors/issue-bulk-update.processor.js';
import { CycleRepository } from './repositories/cycle.repository.js';
import { IssueRepository } from './repositories/issue.repository.js';
import { IssueRelationRepository } from './repositories/issue-relation.repository.js';
import { IssueSequenceRepository } from './repositories/issue-sequence.repository.js';
import { IssueSuggestionRepository } from './repositories/issue-suggestion.repository.js';
import { WorkspaceSettingsRepository } from './repositories/workspace-settings.repository.js';
import { CycleResolver } from './resolvers/cycle.resolver.js';
import { CycleReportResolver } from './resolvers/cycle-report.resolver.js';
import { IssueResolver } from './resolvers/issue.resolver.js';
import { IssueBulkResolver } from './resolvers/issue-bulk.resolver.js';
import { IssueHistoryResolver } from './resolvers/issue-history.resolver.js';
import { IssueRelationResolver } from './resolvers/issue-relation.resolver.js';
import { IssueStatusIssuesResolver } from './resolvers/issue-status-issues.resolver.js';
import { IssueSuggestionResolver } from './resolvers/issue-suggestion.resolver.js';
import { IssueTriageResolver } from './resolvers/issue-triage.resolver.js';
import { ProjectIssuesResolver } from './resolvers/project-issues.resolver.js';
import { WorkspaceSettingsResolver } from './resolvers/workspace-settings.resolver.js';
import { WorkspaceSettingsViewResolver } from './resolvers/workspace-settings-view.resolver.js';
import { CycleScheduler } from './schedulers/cycle.scheduler.js';
import { IssueRetentionScheduler } from './schedulers/issue-retention.scheduler.js';
import { CycleService } from './services/cycle.service.js';
import { CycleManagementService } from './services/cycle-management.service.js';
import { CycleReportService } from './services/cycle-report.service.js';
import { CycleScheduleService } from './services/cycle-schedule.service.js';
import { DuplicateEffectsService } from './services/duplicate-effects.service.js';
import { IssueService } from './services/issue.service.js';
import { IssueBulkService } from './services/issue-bulk.service.js';
import { IssueEstimationService } from './services/issue-estimation.service.js';
import { IssueFilesService } from './services/issue-files.service.js';
import { IssueHistoryService } from './services/issue-history.service.js';
import { IssueOrderService } from './services/issue-order.service.js';
import { IssueRelationService } from './services/issue-relation.service.js';
import { IssueSuggestionService } from './services/issue-suggestion.service.js';
import { IssueSuggestionReasonService } from './services/issue-suggestion-reason.service.js';
import { IssueTriageService } from './services/issue-triage.service.js';
import { IssueWorkflowService } from './services/issue-workflow.service.js';
import { ArchiveIssueTool } from './tools/archive-issue.tool.js';
import { CountIssuesTool } from './tools/count-issues.tool.js';
import { CreateIssueTool } from './tools/create-issue.tool.js';
import { CreateIssueRelationTool } from './tools/create-issue-relation.tool.js';
import { DeleteIssueTool } from './tools/delete-issue.tool.js';
import { DeleteIssueRelationTool } from './tools/delete-issue-relation.tool.js';
import { GetIssueTool } from './tools/get-issue.tool.js';
import { ListIssueAssigneesTool } from './tools/list-issue-assignees.tool.js';
import { ListIssueLabelsTool } from './tools/list-issue-labels.tool.js';
import { ListIssueRelationsTool } from './tools/list-issue-relations.tool.js';
import { ListIssuesTool } from './tools/list-issues.tool.js';
import { MoveIssueTool } from './tools/move-issue.tool.js';
import { MoveSubIssueTool } from './tools/move-sub-issue.tool.js';
import { UnarchiveIssueTool } from './tools/unarchive-issue.tool.js';
import { UpdateIssueTool } from './tools/update-issue.tool.js';
import { UpdateIssueRelationTool } from './tools/update-issue-relation.tool.js';

const tools = [
  ListIssueLabelsTool,
  ArchiveIssueTool,
  CountIssuesTool,
  CreateIssueTool,
  CreateIssueRelationTool,
  DeleteIssueTool,
  DeleteIssueRelationTool,
  GetIssueTool,
  ListIssueAssigneesTool,
  ListIssueRelationsTool,
  ListIssuesTool,
  MoveIssueTool,
  MoveSubIssueTool,
  UnarchiveIssueTool,
  UpdateIssueTool,
  UpdateIssueRelationTool,
];

const issueBulkJobs = [
  IssueBulkJob,
  IssueBulkArchiveJob,
  IssueBulkUnarchiveJob,
  IssueBulkUpdateJob,
  IssueBulkDeleteJob,
];

@Module({
  imports: [
    CommonModule,
    JobHistoryModule.forFeature(issueBulkJobs),
    GraphQLModule.forFeature({
      enums: [
        IssueEstimationType,
        IssueRelationType,
        IssueSuggestionMode,
        IssueSuggestionType,
        IssueSuggestionStatus,
        IssueSuggestionReferenceType,
        IssueTriageAction,
        IssueTriageView,
      ],
    }),
    DatabaseModule,
    GraphQLConnectionModule,
    HistoryModule.forFeature([IssueHistory]),
    CustomFieldModule.forFeature([Issue]),
    CustomViewModule.forFeature([IssueConnection, TriageConnection]),
    FileModule.forFeature([IssueDescriptionFile]),
    AuthModule,
    IssueLabelModule,
    FileMarkdownModule,
    ProjectModule,
    IssueLifecycleModule,
    ScheduleModule,
    IssueStatusModule,
  ],
  providers: [
    ...issueBulkJobs,
    IssueBulkService,
    IssueBulkResolver,
    IssueBulkProcessor,
    IssueBulkArchiveProcessor,
    IssueBulkUnarchiveProcessor,
    IssueBulkUpdateProcessor,
    IssueBulkDeleteProcessor,
    CycleResolver,
    CycleReportResolver,
    CycleReportService,
    CycleManagementService,
    WorkspaceSettingsResolver,
    WorkspaceSettingsViewResolver,
    CycleScheduler,
    CycleService,
    IssueWorkflowService,
    CycleScheduleService,
    IssueRepository,
    IssueAttachmentRepository,
    IssueSequenceRepository,
    CycleRepository,
    WorkspaceSettingsRepository,
    IssueSuggestionRepository,
    IssueRelationRepository,
    IssueEstimationService,
    IssueSuggestionReasonService,
    IssueSuggestionService,
    IssueService,
    IssueFilesService,
    IssueHistoryService,
    IssueOrderService,
    IssueRelationService,
    DuplicateEffectsService,
    IssueResolver,
    IssueSuggestionResolver,
    IssueTriageResolver,
    IssueTriageService,
    IssueHistoryResolver,
    IssueRelationResolver,
    ProjectIssuesResolver,
    IssueStatusIssuesResolver,
    IssueRetentionScheduler,
    ...tools,
  ],
  exports: [
    IssueSuggestionService,
    IssueService,
    IssueOrderService,
    IssueRelationService,
    IssueTriageService,
    ...tools,
  ],
})
export class IssueModule {}
