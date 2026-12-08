import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType({
  description:
    'The complete set of workspace labels to assign to an active issue, replacing any previously assigned labels.',
})
export class SetIssueLabelsInput {
  @Field(() => ID, {
    description: 'The UUID of the active issue whose labels will be replaced.',
  })
  @ZodField(uuidIdSchema)
  issueId!: string;

  @Field(() => [String], {
    description:
      'UUIDs of workspace labels to assign to the issue (up to 100; duplicates are ignored, and an empty list removes all labels).',
  })
  @ZodField((z) => z.array(uuidIdSchema).max(100))
  labelIds!: string[];
}
