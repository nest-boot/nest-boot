import { Workspace } from '@nest-boot/auth';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { MoveWorkflowStateInput } from '@/app/workflow-state/dtos/move-workflow-state.input.js';
import { WorkflowStateService } from '@/app/workflow-state/services/workflow-state.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  toWorkflowStateToolResult,
  workflowStateToolResultSchema,
} from '../utils/to-workflow-state-tool-result.util.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(MoveWorkflowStateInput).strict(),
});

@MastraAuthorize('update', Workspace)
@Injectable()
export class MoveWorkflowStateTool extends BaseTool({
  description:
    'Move a workflow state before or after another state in the same category. Provide exactly one anchor ID.',
  inputSchema,
  outputSchema: workflowStateToolResultSchema,
}) {
  constructor(private readonly workflowStateService: WorkflowStateService) {
    super();
  }

  async execute({ id, input }: z.output<typeof inputSchema>) {
    return toWorkflowStateToolResult(
      await this.workflowStateService.move(getAgentWorkspace(), id, input),
    );
  }
}
