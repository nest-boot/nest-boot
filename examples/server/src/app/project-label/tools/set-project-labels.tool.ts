import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';
import { Project } from '@/app/project/entities/project.entity.js';

import { SetProjectLabelsInput } from '../dtos/set-project-labels.input.js';
import { ProjectLabel } from '../entities/project-label.entity.js';
import { projectLabelToolResultSchema } from '../schemas/project-label-tool-result.schema.js';
import { ProjectLabelService } from '../services/project-label.service.js';

const inputSchema = toZodSchema(SetProjectLabelsInput).strict();

@MastraAuthorize('update', Project)
@MastraAuthorize('read', ProjectLabel)
@Injectable()
export class SetProjectLabelsTool extends BaseTool({
  description:
    'Replace the labels on a project with the complete set provided. Read all existing labels before adding or removing individual labels.',
  inputSchema,
  outputSchema: z.array(projectLabelToolResultSchema),
}) {
  constructor(private readonly projectLabelService: ProjectLabelService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const labels = await this.projectLabelService.setProjectLabels(
      getAgentWorkspace(),
      input,
    );
    return labels.map((label) => projectLabelToolResultSchema.parse(label));
  }
}
