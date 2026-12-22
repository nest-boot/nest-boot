import { InputType, OmitType, PartialType } from '@nest-boot/graphql';
import { ZodOmitType, ZodPartialType } from '@nest-boot/validator';

import { CommentCreateInput } from './comment-create.input.js';

@InputType({
  description:
    'The replacement Markdown body for an existing comment. Omit `body` to keep the current content.',
})
export class CommentUpdateInput extends ZodPartialType(
  ZodOmitType(CommentCreateInput, ['issueId'] as const, OmitType),
  PartialType,
) {}
