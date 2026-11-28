import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import type { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';
import { WorkflowStateType } from '@/app/workflow-state/enums/workflow-state-type.enum.js';

export const workflowStateToolResultSchema = z.object({
  id: bigintIdSchema,
  name: z.string(),
  type: z.enum(WorkflowStateType),
  color: z.string(),
  description: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  archivedAt: z.iso.datetime().nullable(),
});

/**
 * Serializes workflow metadata for the Agent.
 * @param state - The workflow state loaded in the current workspace.
 * @returns The state fields and ISO timestamps used by Agent tools.
 */
export function toWorkflowStateToolResult(state: WorkflowState) {
  return {
    id: state.id,
    name: state.name,
    type: state.type,
    color: state.color,
    description: state.description,
    createdAt: state.createdAt.toISOString(),
    updatedAt: state.updatedAt.toISOString(),
    archivedAt: state.archivedAt?.toISOString() ?? null,
  };
}
