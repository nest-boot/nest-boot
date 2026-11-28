import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { WorkflowStateFieldsInput } from './workflow-state-fields.input.js';

@InputType()
export class UpdateWorkflowStateInput extends ZodPartialType(
  WorkflowStateFieldsInput,
  PartialType,
) {}
