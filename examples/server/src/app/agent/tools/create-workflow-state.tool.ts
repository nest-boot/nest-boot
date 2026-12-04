import { Workspace } from '@nest-boot/auth';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { CreateWorkflowStateInput } from '@/app/workflow-state/dtos/create-workflow-state.input.js';
import { WorkflowStateService } from '@/app/workflow-state/services/workflow-state.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  toWorkflowStateToolResult,
  workflowStateToolResultSchema,
} from '../utils/to-workflow-state-tool-result.util.js';

const inputSchema = toZodSchema(CreateWorkflowStateInput).strict();

@MastraAuthorize('update', Workspace)
@Injectable()
export class CreateWorkflowStateTool extends BaseTool({
  description: 'Add a workflow state to a workspace category.',
  inputSchema,
  outputSchema: workflowStateToolResultSchema,
}) {
  constructor(private readonly workflowStateService: WorkflowStateService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const result = await this.workflowStateService.create(
      getAgentWorkspace(),
      input,
    );
    return toWorkflowStateToolResult(result);
  }
}
