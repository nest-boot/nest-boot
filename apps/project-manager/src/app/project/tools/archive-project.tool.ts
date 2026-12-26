import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { Project } from '../entities/project.entity.js';
import { ProjectService } from '../services/project.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });
const resultSchema = z.object({
  id: uuidIdSchema,
  name: z.string(),
  archivedAt: z.iso.datetime().nullable(),
});

@MastraAuthorize('update', Project)
@Injectable()
export class ArchiveProjectTool extends BaseTool({
  description:
    'Archive a project and its issues after resolving all open issues.',
  inputSchema,
  outputSchema: resultSchema,
}) {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const result = await this.projectService.archiveProject(
      getAgentWorkspace(),
      input.id,
    );
    return {
      id: result.id,
      name: result.name,
      archivedAt: result.archivedAt?.toISOString() ?? null,
    };
  }
}
