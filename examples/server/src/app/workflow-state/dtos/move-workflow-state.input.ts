import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';

@InputType()
export class MoveWorkflowStateInput {
  @Field(() => ID, { nullable: true })
  @ZodField(bigintIdSchema.nullish())
  beforeId?: string | null;

  @Field(() => ID, { nullable: true })
  @ZodField(bigintIdSchema.nullish())
  afterId?: string | null;
}
