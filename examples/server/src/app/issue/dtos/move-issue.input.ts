import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType({
  description:
    'Relative anchor for manually reordering an issue or sub-issue. Supply exactly one of `beforeId` or `afterId`.',
})
export class MoveIssueInput {
  @Field(() => ID, {
    nullable: true,
    description:
      'UUID of the active anchor issue (or sibling sub-issue) before which the moved issue should be placed.',
  })
  @ZodField(uuidIdSchema.nullish())
  beforeId?: string | null;

  @Field(() => ID, {
    nullable: true,
    description:
      'UUID of the active anchor issue (or sibling sub-issue) after which the moved issue should be placed.',
  })
  @ZodField(uuidIdSchema.nullish())
  afterId?: string | null;
}
