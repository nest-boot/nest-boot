import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { FileModule } from '@nest-boot/file';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { FileMarkdownModule } from '@/app/file-markdown/file-markdown.module.js';
import { ProjectModule } from '@/app/project/project.module.js';

import { ProjectCommentBodyFile } from './entities/project-comment-body-file.entity.js';
import { ProjectCommentRepository } from './repositories/project-comment.repository.js';
import { ProjectCommentResolver } from './resolvers/project-comment.resolver.js';
import { ProjectCommentsResolver } from './resolvers/project-comments.resolver.js';
import { ProjectCommentService } from './services/project-comment.service.js';
import { CreateProjectCommentTool } from './tools/create-project-comment.tool.js';
import { DeleteProjectCommentTool } from './tools/delete-project-comment.tool.js';
import { GetProjectCommentTool } from './tools/get-project-comment.tool.js';
import { ListProjectCommentsTool } from './tools/list-project-comments.tool.js';
import { UpdateProjectCommentTool } from './tools/update-project-comment.tool.js';

const tools = [
  CreateProjectCommentTool,
  DeleteProjectCommentTool,
  GetProjectCommentTool,
  ListProjectCommentsTool,
  UpdateProjectCommentTool,
];

@Module({
  imports: [
    DatabaseModule,
    GraphQLConnectionModule,
    FileModule.forFeature([ProjectCommentBodyFile]),
    AuthModule,
    FileMarkdownModule,
    ProjectModule,
  ],
  providers: [
    ProjectCommentRepository,
    ProjectCommentService,
    ProjectCommentResolver,
    ProjectCommentsResolver,
    ...tools,
  ],
  exports: [ProjectCommentService, ...tools],
})
export class ProjectCommentModule {}
