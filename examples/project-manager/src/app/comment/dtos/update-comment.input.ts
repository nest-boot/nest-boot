import { InputType, OmitType, PartialType } from '@nest-boot/graphql';
import { ZodOmitType, ZodPartialType } from '@nest-boot/validator';

import { CreateCommentInput } from './create-comment.input.js';

@InputType({
  description:
    'The replacement Markdown body for an existing comment. Omit `body` to keep the current content.',
})
export class UpdateCommentInput extends ZodPartialType(
  ZodOmitType(CreateCommentInput, ['issueId'] as const, OmitType),
  PartialType,
) {}
