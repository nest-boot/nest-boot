import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { RequestContext } from '@nest-boot/request-context';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { CreateProjectInput } from '@/app/project/dtos/create-project.input.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { createOnce } from '../utils/create-once.util.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = toZodSchema(CreateProjectInput).strict();
const outputSchema = z.object({ id: uuidIdSchema, name: z.string() });
const projectCreation = Symbol('agent-project-creation');

@PreAuthorize('create', Project)
@Injectable()
export class CreateProjectTool extends BaseTool({
  description: 'Create a project in the current workspace.',
  inputSchema,
  outputSchema,
}) {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  static get creation(): Promise<z.output<typeof outputSchema>> | undefined {
    return RequestContext.get(projectCreation);
  }

  async execute(input: z.output<typeof inputSchema>) {
    return await createOnce(projectCreation, async () => {
      const { id, name } = await this.projectService.create(
        getAgentWorkspace(),
        input,
      );
      return { id, name };
    });
  }
}
