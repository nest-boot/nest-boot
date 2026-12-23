import { InputType, OmitType, PartialType } from '@nest-boot/graphql';
import { ZodOmitType, ZodPartialType } from '@nest-boot/validator';

import { IssueCommentCreateInput } from './issue-comment-create.input.js';

@InputType({
  description:
    'The replacement Markdown body for an existing comment. Omit `body` to keep the current content.',
})
export class IssueCommentUpdateInput extends ZodPartialType(
  ZodOmitType(
    IssueCommentCreateInput,
    ['issueId', 'parentId'] as const,
    OmitType,
  ),
  PartialType,
) {}
