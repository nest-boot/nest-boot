import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { WorkflowStateFieldsInput } from './workflow-state-fields.input.js';

@InputType({
  description:
    'The changes to apply to an existing workflow state. Omitted fields keep their current values; the state’s `type` cannot be changed.',
})
export class UpdateWorkflowStateInput extends ZodPartialType(
  WorkflowStateFieldsInput,
  PartialType,
) {}
