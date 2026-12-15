import { ConfigModule } from '@nest-boot/config';
import { FileModule, WorkspaceFileModule } from '@nest-boot/file';
import { Module } from '@nestjs/common';

import { FileMarkdownService } from './services/file-markdown.service.js';

@Module({
  imports: [ConfigModule, FileModule, WorkspaceFileModule],
  providers: [FileMarkdownService],
  exports: [FileMarkdownService],
})
export class FileMarkdownModule {}
