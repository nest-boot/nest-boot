import { WorkspaceFileModule as FileModule } from '@nest-boot/file';
import { JobHistoryModule } from '@nest-boot/job-history';
import { Module } from '@nestjs/common';

import { CommonModule } from '@/app/common/common.module.js';

import { WorkspaceFileBulkJob } from './jobs/workspace-file-bulk.job.js';
import { WorkspaceFileBulkProcessor } from './processors/workspace-file-bulk.processor.js';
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

@Module({
  imports: [
    CommonModule,
    JobHistoryModule.forFeature([WorkspaceFileBulkJob]),
    FileModule,
  ],
  providers: [
    WorkspaceFileBulkJob,
    WorkspaceFileBulkService,
    WorkspaceFileBulkResolver,
    WorkspaceFileBulkProcessor,
    ...tools,
  ],
  exports: tools,
})
export class WorkspaceFileModule {}
