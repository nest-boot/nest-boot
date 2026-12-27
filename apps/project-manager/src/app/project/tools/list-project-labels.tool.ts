import { t } from '@nest-boot/i18n';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';

import { toolPaginationSchema } from '@/app/common/schemas/tool-pagination.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';
import { ProjectLabel } from '@/app/project-label/entities/project-label.entity.js';
import { projectLabelToolResultSchema } from '@/app/project-label/schemas/project-label-tool-result.schema.js';
import { ProjectLabelService } from '@/app/project-label/services/project-label.service.js';

import { ProjectService } from '../services/project.service.js';

const inputSchema = toolPaginationSchema.extend({
  projectId: uuidIdSchema.optional(),
});

@MastraAuthorize('read', ProjectLabel)
@Injectable()
export class ListProjectLabelsTool extends BaseTool({
  description:
    'List active project labels and groups in the current workspace. Only assign ordinary labels. Filter by project ID to see labels already assigned to that project.',
  inputSchema,
  outputSchema: z.object({
    labels: z.array(projectLabelToolResultSchema),
    nextCursor: z.string().nullable(),
  }),
}) {
  constructor(
    private readonly projectLabelService: ProjectLabelService,
    private readonly projectService: ProjectService,
  ) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const workspace = getAgentWorkspace();
    const { projectId, ...args } = input;
    const project = projectId
      ? await this.projectService.get(workspace, projectId)
      : undefined;
    if (project === null) {
      throw new NotFoundException(t('project:not_found'));
    }
    const page = await this.projectLabelService.list(
      workspace,
      { ...args, activeOnly: true },
      project,
    );
    return {
      labels: page.edges.map(({ node }) =>
        projectLabelToolResultSchema.parse(node),
      ),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
