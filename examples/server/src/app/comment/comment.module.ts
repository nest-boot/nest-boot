import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { FileModule } from '@/app/file/file.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';

import { Comment } from './entities/comment.entity.js';
import { CommentResolver } from './resolvers/comment.resolver.js';
import { IssueCommentsResolver } from './resolvers/issue-comments.resolver.js';
import { CommentService } from './services/comment.service.js';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature({ entities: [Comment] }),
    AuthModule,
    GraphQLConnectionModule,
    FileModule,
    IssueModule,
  ],
  providers: [CommentService, CommentResolver, IssueCommentsResolver],
  exports: [CommentService],
})
export class CommentModule {}
