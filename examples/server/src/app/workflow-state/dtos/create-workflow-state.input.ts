import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { WorkflowStateType } from '../enums/workflow-state-type.enum.js';
import { WorkflowStateFieldsInput } from './workflow-state-fields.input.js';

@InputType({
  description:
    'The name, color, and immutable category for creating a new workflow state in the workspace (up to 50 states per workspace).',
})
export class CreateWorkflowStateInput extends WorkflowStateFieldsInput {
  @Field(() => WorkflowStateType, {
    description:
      'The lifecycle category for the new workflow state. Cannot be changed after creation.',
  })
  @ZodField((z) => z.enum(WorkflowStateType))
  type!: WorkflowStateType;
}
