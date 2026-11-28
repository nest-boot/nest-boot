import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { WorkflowStateType } from '../enums/workflow-state-type.enum.js';
import { WorkflowStateFieldsInput } from './workflow-state-fields.input.js';

@InputType()
export class CreateWorkflowStateInput extends WorkflowStateFieldsInput {
  @Field(() => WorkflowStateType)
  @ZodField((z) => z.enum(WorkflowStateType))
  type!: WorkflowStateType;
}
