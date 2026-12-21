import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule } from '@nest-boot/file';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';

import { CommentBodyFile } from './entities/comment-body-file.entity.js';
import { CommentRepository } from './repositories/comment.repository.js';
import { CommentResolver } from './resolvers/comment.resolver.js';
import { IssueCommentsResolver } from './resolvers/issue-comments.resolver.js';
import { CommentService } from './services/comment.service.js';
import { CreateCommentTool } from './tools/create-comment.tool.js';
import { DeleteCommentTool } from './tools/delete-comment.tool.js';
import { GetCommentTool } from './tools/get-comment.tool.js';
import { ListCommentsTool } from './tools/list-comments.tool.js';
import { UpdateCommentTool } from './tools/update-comment.tool.js';

const tools = [
  CreateCommentTool,
  DeleteCommentTool,
  GetCommentTool,
  ListCommentsTool,
  UpdateCommentTool,
];

@Module({
  imports: [
    DatabaseModule,
    FileModule.forFeature([CommentBodyFile]),
    AuthModule,
    FileMarkdownModule,
    GraphQLConnectionModule,
    IssueModule,
  ],
  providers: [
    CommentRepository,
    CommentService,
    CommentResolver,
    IssueCommentsResolver,
    ...tools,
  ],
  exports: [CommentService, ...tools],
})
export class CommentModule {}
