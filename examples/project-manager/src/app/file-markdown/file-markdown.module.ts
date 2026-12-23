import { ConfigModule } from '@nest-boot/config';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule, WorkspaceFileModule } from '@nest-boot/file';
import { Module } from '@nestjs/common';

import { IssueCommentBodyFileRepository } from './repositories/issue-comment-body-file.repository.js';
import { IssueDescriptionFileRepository } from './repositories/issue-description-file.repository.js';
import { ProjectCommentBodyFileRepository } from './repositories/project-comment-body-file.repository.js';
import { ProjectDescriptionFileRepository } from './repositories/project-description-file.repository.js';
import { FileMarkdownService } from './services/file-markdown.service.js';

@Module({
  imports: [DatabaseModule, ConfigModule, FileModule, WorkspaceFileModule],
  providers: [
    IssueCommentBodyFileRepository,
    ProjectCommentBodyFileRepository,
    IssueDescriptionFileRepository,
    ProjectDescriptionFileRepository,
    FileMarkdownService,
  ],
  exports: [FileMarkdownService],
})
export class FileMarkdownModule {}
