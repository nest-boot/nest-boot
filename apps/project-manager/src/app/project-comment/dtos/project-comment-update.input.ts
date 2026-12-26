import { InputType, OmitType, PartialType } from '@nest-boot/graphql';
import { ZodOmitType, ZodPartialType } from '@nest-boot/validator';

import { ProjectCommentCreateInput } from './project-comment-create.input.js';

@InputType({
  description:
    'The replacement Markdown body for an existing comment. Omit `body` to keep the current content.',
})
export class ProjectCommentUpdateInput extends ZodPartialType(
  ZodOmitType(
    ProjectCommentCreateInput,
    ['projectId', 'parentId'] as const,
    OmitType,
  ),
  PartialType,
) {}
