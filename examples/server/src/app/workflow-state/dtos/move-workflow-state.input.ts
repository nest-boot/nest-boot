import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType()
export class MoveWorkflowStateInput {
  @Field(() => ID, { nullable: true })
  @ZodField(uuidIdSchema.nullish())
  beforeId?: string | null;

  @Field(() => ID, { nullable: true })
  @ZodField(uuidIdSchema.nullish())
  afterId?: string | null;
}
