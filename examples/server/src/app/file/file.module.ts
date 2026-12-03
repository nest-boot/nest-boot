import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { ScheduleModule } from '@nest-boot/schedule';
import { StorageModule } from '@nest-boot/storage';
import { StorageGraphQLModule } from '@nest-boot/storage-graphql';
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
    DatabaseModule,
    DatabaseModule.forFeature({
      entities: [File, FileDeletion, FileReference],
    }),
    AuthModule,
    GraphQLConnectionModule,
    ScheduleModule,
    StorageModule,
    StorageGraphQLModule,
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
