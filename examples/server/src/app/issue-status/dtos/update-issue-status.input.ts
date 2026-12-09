import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { IssueStatusFieldsInput } from './issue-status-fields.input.js';

@InputType({
  description:
    'The changes to apply to an existing issue status. Omitted fields keep their current values; the status’s `type` cannot be changed.',
})
export class UpdateIssueStatusInput extends ZodPartialType(
  IssueStatusFieldsInput,
  PartialType,
) {}
