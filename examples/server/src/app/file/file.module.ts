import { CustomFieldModule } from '@nest-boot/custom-field';
import { DatabaseModule } from '@nest-boot/database';
import { Module } from '@nestjs/common';

import { File } from './entities/file.entity.js';
import { FileDeletion } from './entities/file-deletion.entity.js';
import { FileReference } from './entities/file-reference.entity.js';
import { CommentFilesResolver } from './resolvers/comment-files.resolver.js';
import { FileResolver } from './resolvers/file.resolver.js';
import { IssueFilesResolver } from './resolvers/issue-files.resolver.js';
import { FileRetentionScheduler } from './schedulers/file-retention.scheduler.js';
import { FileService } from './services/file.service.js';
import { FileMarkdownService } from './services/file-markdown.service.js';

@Module({
  imports: [
    CustomFieldModule.forFeature([File]),
    DatabaseModule.forFeature([File, FileDeletion, FileReference]),
  ],
  providers: [
    FileService,
    FileMarkdownService,
    FileResolver,
    IssueFilesResolver,
    CommentFilesResolver,
    FileRetentionScheduler,
  ],
  exports: [FileService, FileMarkdownService],
})
export class FileModule {}
