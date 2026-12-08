import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType({
  description:
    'The target issue and Markdown message body for creating a new comment.',
})
export class CreateCommentInput {
  @Field(() => ID, {
    description: 'The UUID of the active issue to post the comment on.',
  })
  @ZodField(uuidIdSchema)
  issueId!: string;

  @Field(() => String, {
    description:
      'The comment message in Markdown, non-empty and up to 100,000 characters.',
  })
  @ZodField((z) =>
    z
      .string()
      .max(100_000)
      .refine((body) => body.trim().length > 0),
  )
  body!: string;
}
