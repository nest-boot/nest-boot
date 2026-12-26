import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';

import { toolPaginationSchema } from '@/app/common/schemas/tool-pagination.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { ProjectComment } from '../entities/project-comment.entity.js';
import { projectCommentToolResultSchema } from '../schemas/project-comment-tool-result.schema.js';
import { ProjectCommentService } from '../services/project-comment.service.js';

const inputSchema = toolPaginationSchema.extend({
  projectId: uuidIdSchema,
  parentId: uuidIdSchema.optional(),
  query: z.string().trim().min(1).max(240).optional(),
});

@MastraAuthorize('read', ProjectComment)
@MastraAuthorize('read', Project)
@Injectable()
export class ListProjectCommentsTool extends BaseTool({
  description:
    'List root comments or direct replies to parentId in the current workspace, with optional full-text query search. Requires a project ID.',
  inputSchema,
  outputSchema: z.object({
    comments: z.array(projectCommentToolResultSchema),
    nextCursor: z.string().nullable(),
  }),
}) {
  constructor(
    private readonly projectCommentService: ProjectCommentService,
    private readonly projectService: ProjectService,
  ) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const workspace = getAgentWorkspace();
    const { projectId, parentId, ...args } = input;
    const project = await this.projectService.get(workspace, projectId);
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    const page = await this.projectCommentService.list(
      workspace,
      project,
      args,
      parentId,
    );
    return {
      comments: page.edges.map(({ node }) =>
        projectCommentToolResultSchema.parse(node),
      ),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
