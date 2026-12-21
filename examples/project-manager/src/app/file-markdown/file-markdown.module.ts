import { ConfigModule } from '@nest-boot/config';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule, WorkspaceFileModule } from '@nest-boot/file';
import { Module } from '@nestjs/common';

import { CommentFileRepository } from './repositories/comment-file.repository.js';
import { IssueFileRepository } from './repositories/issue-file.repository.js';
import { FileMarkdownResolver } from './resolvers/file-markdown.resolver.js';
import { FileMarkdownService } from './services/file-markdown.service.js';

@Module({
  imports: [DatabaseModule, ConfigModule, FileModule, WorkspaceFileModule],
  providers: [
    CommentFileRepository,
    IssueFileRepository,
    FileMarkdownService,
    FileMarkdownResolver,
  ],
  exports: [FileMarkdownService],
})
export class FileMarkdownModule {}
