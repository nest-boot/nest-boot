import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule } from '@nest-boot/file';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { IssueModule } from '@/app/issue/issue.module.js';

import { IssueCommentBodyFile } from './entities/issue-comment-body-file.entity.js';
import { IssueCommentRepository } from './repositories/issue-comment.repository.js';
import { IssueCommentResolver } from './resolvers/issue-comment.resolver.js';
import { IssueCommentsResolver } from './resolvers/issue-comments.resolver.js';
import { IssueCommentService } from './services/issue-comment.service.js';
import { CreateIssueCommentTool } from './tools/create-issue-comment.tool.js';
import { DeleteIssueCommentTool } from './tools/delete-issue-comment.tool.js';
import { GetIssueCommentTool } from './tools/get-issue-comment.tool.js';
import { ListIssueCommentsTool } from './tools/list-issue-comments.tool.js';
import { UpdateIssueCommentTool } from './tools/update-issue-comment.tool.js';

const tools = [
  CreateIssueCommentTool,
  DeleteIssueCommentTool,
  GetIssueCommentTool,
  ListIssueCommentsTool,
  UpdateIssueCommentTool,
];

@Module({
  imports: [
    DatabaseModule,
    GraphQLConnectionModule,
    FileModule.forFeature([IssueCommentBodyFile]),
    AuthModule,
    FileMarkdownModule,
    IssueModule,
  ],
  providers: [
    IssueCommentRepository,
    IssueCommentService,
    IssueCommentResolver,
    IssueCommentsResolver,
    ...tools,
  ],
  exports: [IssueCommentService, ...tools],
})
export class IssueCommentModule {}
