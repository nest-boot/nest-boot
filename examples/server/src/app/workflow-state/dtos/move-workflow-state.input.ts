import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType({
  description:
    'Relative anchor for reordering a workflow state within its `type` category. Supply exactly one of `beforeId` or `afterId`.',
})
export class MoveWorkflowStateInput {
  @Field(() => ID, {
    nullable: true,
    description:
      'UUID of another workflow state in the same `type` category before which the state should be placed.',
  })
  @ZodField(uuidIdSchema.nullish())
  beforeId?: string | null;

  @Field(() => ID, {
    nullable: true,
    description:
      'UUID of another workflow state in the same `type` category after which the state should be placed.',
  })
  @ZodField(uuidIdSchema.nullish())
  afterId?: string | null;
}
