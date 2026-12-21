import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType({
  description: 'A ready workspace file and the active issue to attach it to.',
})
export class CreateIssueAttachmentInput {
  @Field(() => ID, {
    description: 'UUID of the issue in the current workspace.',
  })
  @ZodField(uuidIdSchema)
  issueId!: string;

  @Field(() => ID, {
    description: 'UUID of a ready file in the same workspace.',
  })
  @ZodField(uuidIdSchema)
  fileId!: string;
}
