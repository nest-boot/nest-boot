import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import { UpdateProjectInput } from '@/app/project/dtos/update-project.input.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({
  id: bigintIdSchema,
  input: toZodSchema(UpdateProjectInput).strict(),
});
const resultSchema = z.object({
  id: bigintIdSchema,
  name: z.string(),
  archivedAt: z.iso.datetime().nullable(),
});

@Can('update', Project)
@Injectable()
export class UpdateProjectTool extends BaseTool({
  description:
    'Update a project by ID. Restore archived projects before editing.',
  inputSchema,
  outputSchema: resultSchema,
}) {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const result = await this.projectService.update(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return {
      id: result.id,
      name: result.name,
      archivedAt: result.archivedAt?.toISOString() ?? null,
    };
  }
}
