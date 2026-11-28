import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';

@InputType()
export class SetIssueLabelsInput {
  @Field(() => ID)
  @ZodField(bigintIdSchema)
  issueId!: string;

  @Field(() => [String])
  @ZodField((z) => z.array(bigintIdSchema).max(100))
  labelIds!: string[];
}
