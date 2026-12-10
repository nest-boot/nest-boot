import { WorkspaceFileModule } from '@nest-boot/file';
import { Module } from '@nestjs/common';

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
  imports: [WorkspaceFileModule],
  providers: tools,
  exports: tools,
})
export class WorkspaceFileToolsModule {}
