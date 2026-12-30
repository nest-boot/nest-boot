import { AuthModule } from '@nest-boot/auth';
import { CustomFieldModule } from '@nest-boot/custom-field';
import { CustomViewModule } from '@nest-boot/custom-view';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule } from '@nest-boot/file';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { HistoryModule } from '@nest-boot/history';
import { JobHistoryModule } from '@nest-boot/job-history';
import { ScheduleModule } from '@nest-boot/schedule';
import { Module } from '@nestjs/common';

import { CommonModule } from '@/app/common/common.module.js';
import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { IssueLifecycleModule } from '@/app/issue-lifecycle/issue-lifecycle.module.js';
import { ProjectLabelModule } from '@/app/project-label/project-label.module.js';
import { ProjectStatusModule } from '@/app/project-status/project-status.module.js';

import { ProjectConnection } from './dtos/project.connection.js';
import { Project } from './entities/project.entity.js';
import { ProjectDescriptionFile } from './entities/project-description-file.entity.js';
import { ProjectHistory } from './entities/project-history.entity.js';
import { ProjectBulkJob } from './jobs/project-bulk.job.js';
import { ProjectBulkArchiveJob } from './jobs/project-bulk-archive.job.js';
import { ProjectBulkDeleteJob } from './jobs/project-bulk-delete.job.js';
import { ProjectBulkUnarchiveJob } from './jobs/project-bulk-unarchive.job.js';
import { ProjectBulkUpdateJob } from './jobs/project-bulk-update.job.js';
import { ProjectBulkProcessor } from './processors/project-bulk.processor.js';
import { ProjectBulkArchiveProcessor } from './processors/project-bulk-archive.processor.js';
import { ProjectBulkDeleteProcessor } from './processors/project-bulk-delete.processor.js';
import { ProjectBulkUnarchiveProcessor } from './processors/project-bulk-unarchive.processor.js';
import { ProjectBulkUpdateProcessor } from './processors/project-bulk-update.processor.js';
import { ProjectRepository } from './repositories/project.repository.js';
import { ProjectResolver } from './resolvers/project.resolver.js';
import { ProjectBulkResolver } from './resolvers/project-bulk.resolver.js';
import { ProjectHistoryResolver } from './resolvers/project-history.resolver.js';
import { ProjectStatusProjectsResolver } from './resolvers/project-status-projects.resolver.js';
import { ProjectRetentionScheduler } from './schedulers/project-retention.scheduler.js';
import { ProjectService } from './services/project.service.js';
import { ProjectBulkService } from './services/project-bulk.service.js';
import { ProjectHistoryService } from './services/project-history.service.js';
import { ProjectMemberService } from './services/project-member.service.js';
import { ArchiveProjectTool } from './tools/archive-project.tool.js';
import { CountProjectsTool } from './tools/count-projects.tool.js';
import { CreateProjectTool } from './tools/create-project.tool.js';
import { DeleteProjectTool } from './tools/delete-project.tool.js';
import { GetProjectTool } from './tools/get-project.tool.js';
import { ListProjectLabelsTool } from './tools/list-project-labels.tool.js';
import { ListProjectsTool } from './tools/list-projects.tool.js';
import { UnarchiveProjectTool } from './tools/unarchive-project.tool.js';
import { UpdateProjectTool } from './tools/update-project.tool.js';

const tools = [
  ListProjectLabelsTool,
  ArchiveProjectTool,
  CountProjectsTool,
  CreateProjectTool,
  DeleteProjectTool,
  GetProjectTool,
  ListProjectsTool,
  UnarchiveProjectTool,
  UpdateProjectTool,
];

const projectBulkJobs = [
  ProjectBulkJob,
  ProjectBulkArchiveJob,
  ProjectBulkUnarchiveJob,
  ProjectBulkUpdateJob,
  ProjectBulkDeleteJob,
];

@Module({
  imports: [
    CommonModule,
    JobHistoryModule.forFeature(projectBulkJobs),
    DatabaseModule,
    IssueLifecycleModule,
    GraphQLConnectionModule,
    HistoryModule.forFeature([ProjectHistory]),
    CustomFieldModule.forFeature([Project]),
    CustomViewModule.forFeature([ProjectConnection]),
    FileModule.forFeature([ProjectDescriptionFile]),
    ProjectLabelModule,
    FileMarkdownModule,
    AuthModule,
    ProjectStatusModule,
    ScheduleModule,
  ],
  providers: [
    ...projectBulkJobs,
    ProjectBulkService,
    ProjectBulkResolver,
    ProjectBulkProcessor,
    ProjectBulkArchiveProcessor,
    ProjectBulkUnarchiveProcessor,
    ProjectBulkUpdateProcessor,
    ProjectBulkDeleteProcessor,
    ProjectRepository,
    ProjectService,
    ProjectMemberService,
    ProjectHistoryService,
    ProjectResolver,
    ProjectStatusProjectsResolver,
    ProjectHistoryResolver,
    ProjectRetentionScheduler,
    ...tools,
  ],
  exports: [ProjectService, ...tools],
})
export class ProjectModule {}
