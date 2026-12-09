import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType({
  description:
    'Relative anchor for reordering a project status within its `type` category. Supply exactly one of `beforeId` or `afterId`.',
})
export class MoveProjectStatusInput {
  @Field(() => ID, {
    nullable: true,
    description:
      'UUID of another project status in the same `type` category before which the status should be placed.',
  })
  @ZodField(uuidIdSchema.nullish())
  beforeId?: string | null;

  @Field(() => ID, {
    nullable: true,
    description:
      'UUID of another project status in the same `type` category after which the status should be placed.',
  })
  @ZodField(uuidIdSchema.nullish())
  afterId?: string | null;
}
