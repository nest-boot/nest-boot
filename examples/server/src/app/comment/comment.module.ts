import { DatabaseModule } from '@nest-boot/database';
import { FileModule } from '@nest-boot/file';
import { Module } from '@nestjs/common';

import { IssueModule } from '@/app/issue/issue.module.js';

import { Comment } from './entities/comment.entity.js';
import { CommentResolver } from './resolvers/comment.resolver.js';
import { IssueCommentsResolver } from './resolvers/issue-comments.resolver.js';
import { CommentService } from './services/comment.service.js';

@Module({
  imports: [
    DatabaseModule.forFeature({ entities: [Comment] }),
    FileModule.forFeature([Comment]),
    IssueModule,
  ],
  providers: [CommentService, CommentResolver, IssueCommentsResolver],
  exports: [CommentService],
})
export class CommentModule {}
