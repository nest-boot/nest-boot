import { DatabaseModule } from '@nest-boot/database';
import { Module } from '@nestjs/common';

import { FileModule } from '@/app/file/file.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';

import { Comment } from './entities/comment.entity.js';
import { CommentResolver } from './resolvers/comment.resolver.js';
import { IssueCommentsResolver } from './resolvers/issue-comments.resolver.js';
import { CommentService } from './services/comment.service.js';

@Module({
  imports: [
    DatabaseModule.forFeature({ entities: [Comment] }),
    FileModule,
    IssueModule,
  ],
  providers: [CommentService, CommentResolver, IssueCommentsResolver],
  exports: [CommentService],
})
export class CommentModule {}
