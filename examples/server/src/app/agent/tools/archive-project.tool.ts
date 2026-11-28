import { Can } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: bigintIdSchema });
const resultSchema = z.object({
  id: bigintIdSchema,
  name: z.string(),
  archivedAt: z.iso.datetime().nullable(),
});

@Can('update', Project)
@Injectable()
export class ArchiveProjectTool extends BaseTool({
  description: 'Archive a workspace project without deleting it.',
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
