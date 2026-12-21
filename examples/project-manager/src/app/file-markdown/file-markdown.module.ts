import { ConfigModule } from '@nest-boot/config';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule, WorkspaceFileModule } from '@nest-boot/file';
import { Module } from '@nestjs/common';

import { CommentBodyFileRepository } from './repositories/comment-body-file.repository.js';
import { IssueDescriptionFileRepository } from './repositories/issue-description-file.repository.js';
import { ProjectDescriptionFileRepository } from './repositories/project-description-file.repository.js';
import { FileMarkdownService } from './services/file-markdown.service.js';

@Module({
  imports: [DatabaseModule, ConfigModule, FileModule, WorkspaceFileModule],
  providers: [
    CommentBodyFileRepository,
    IssueDescriptionFileRepository,
    ProjectDescriptionFileRepository,
    FileMarkdownService,
  ],
  exports: [FileMarkdownService],
})
export class FileMarkdownModule {}
