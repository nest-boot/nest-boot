import { WorkspaceFileModule as FileModule } from '@nest-boot/file';
import { JobHistoryModule } from '@nest-boot/job-history';
import { Module } from '@nestjs/common';

import { CommonModule } from '@/app/common/common.module.js';

import { WorkspaceFileBulkJob } from './jobs/workspace-file-bulk.job.js';
import { WorkspaceFileBulkDeleteJob } from './jobs/workspace-file-bulk-delete.job.js';
import { WorkspaceFileBulkProcessor } from './processors/workspace-file-bulk.processor.js';
import { WorkspaceFileBulkDeleteProcessor } from './processors/workspace-file-bulk-delete.processor.js';
import { WorkspaceFileBulkResolver } from './resolvers/workspace-file-bulk.resolver.js';
import { WorkspaceFileBulkService } from './services/workspace-file-bulk.service.js';
import { CreateFileTool } from './tools/create-file.tool.js';
import { DeleteFileTool } from './tools/delete-file.tool.js';
import { GetFileTool } from './tools/get-file.tool.js';
import { ListFilesTool } from './tools/list-files.tool.js';
import { UpdateFileTool } from './tools/update-file.tool.js';

const tools = [
  CreateFileTool,
  DeleteFileTool,
  GetFileTool,
  ListFilesTool,
  UpdateFileTool,
];

const workspaceFileBulkJobs = [
  WorkspaceFileBulkJob,
  WorkspaceFileBulkDeleteJob,
];

@Module({
  imports: [
    CommonModule,
    JobHistoryModule.forFeature(workspaceFileBulkJobs),
    FileModule,
  ],
  providers: [
    ...workspaceFileBulkJobs,
    WorkspaceFileBulkService,
    WorkspaceFileBulkResolver,
    WorkspaceFileBulkProcessor,
    WorkspaceFileBulkDeleteProcessor,
    ...tools,
  ],
  exports: tools,
})
export class WorkspaceFileModule {}
