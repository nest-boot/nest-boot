import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule } from '@nest-boot/file';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';

import { Comment } from './entities/comment.entity.js';
import { CommentRepository } from './repositories/comment.repository.js';
import { CommentResolver } from './resolvers/comment.resolver.js';
import { IssueCommentsResolver } from './resolvers/issue-comments.resolver.js';
import { CommentService } from './services/comment.service.js';

@Module({
  imports: [
    DatabaseModule.forFeature({ repositories: [CommentRepository] }),
    FileModule.forFeature([Comment]),
    AuthModule,
    FileMarkdownModule,
    GraphQLConnectionModule,
    IssueModule,
  ],
  providers: [CommentService, CommentResolver, IssueCommentsResolver],
  exports: [CommentService],
})
export class CommentModule {}
