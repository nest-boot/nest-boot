import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';
import { WorkflowStateService } from '@/app/workflow-state/services/workflow-state.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  toWorkflowStateToolResult,
  workflowStateToolResultSchema,
} from '../utils/to-workflow-state-tool-result.util.js';

@PreAuthorize('read', WorkflowState)
@Injectable()
export class ListWorkflowStatesTool extends BaseTool({
  description: 'List the valid issue workflow states of the current workspace.',
  inputSchema: z.strictObject({}),
  outputSchema: z.object({
    states: z.array(workflowStateToolResultSchema),
  }),
}) {
  constructor(private readonly workflowStateService: WorkflowStateService) {
    super();
  }

  async execute() {
    const page = await this.workflowStateService.list(getAgentWorkspace(), {
      first: 100,
    });
    return {
      states: page.edges.map(({ node }) => toWorkflowStateToolResult(node)),
    };
  }
}
