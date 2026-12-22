import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { CreateIssueInput } from './create-issue.input.js';

@InputType({
  description:
    'The changes to apply to an existing active issue. Omit a field to keep its current value; pass null on nullable associations or attributes (`description`, `projectId`, `cycleId`, `parentId`, `assigneeId`, `dueDate`, `estimate`, `priority`) to clear them.',
})
export class UpdateIssueInput extends ZodPartialType(
  CreateIssueInput,
  PartialType,
) {}
