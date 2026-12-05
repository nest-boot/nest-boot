import { Workspace } from '@nest-boot/auth';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { UpdateWorkflowStateInput } from '@/app/workflow-state/dtos/update-workflow-state.input.js';
import { WorkflowStateService } from '@/app/workflow-state/services/workflow-state.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  toWorkflowStateToolResult,
  workflowStateToolResultSchema,
} from '../utils/to-workflow-state-tool-result.util.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(UpdateWorkflowStateInput).strict(),
});

@MastraAuthorize('update', Workspace)
@Injectable()
export class UpdateWorkflowStateTool extends BaseTool({
  description: 'Update a workflow state name, color, or description by ID.',
  inputSchema,
  outputSchema: workflowStateToolResultSchema,
}) {
  constructor(private readonly workflowStateService: WorkflowStateService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const result = await this.workflowStateService.update(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return toWorkflowStateToolResult(result);
  }
}
