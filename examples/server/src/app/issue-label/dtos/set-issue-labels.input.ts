import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType()
export class SetIssueLabelsInput {
  @Field(() => ID)
  @ZodField(uuidIdSchema)
  issueId!: string;

  @Field(() => [String])
  @ZodField((z) => z.array(uuidIdSchema).max(100))
  labelIds!: string[];
}
