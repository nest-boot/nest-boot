import { InputType, OmitType, PartialType } from '@nest-boot/graphql';
import { ZodOmitType, ZodPartialType } from '@nest-boot/validator';

import { CreateCommentInput } from './create-comment.input.js';

@InputType()
export class UpdateCommentInput extends ZodPartialType(
  ZodOmitType(CreateCommentInput, ['issueId'] as const, OmitType),
  PartialType,
) {}
