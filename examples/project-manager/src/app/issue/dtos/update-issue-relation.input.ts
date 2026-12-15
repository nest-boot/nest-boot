import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { CreateIssueRelationInput } from './create-issue-relation.input.js';

@InputType({
  description:
    'Changes to an existing issue relation’s type or endpoints. Omitted fields keep their current values, and the resulting source and target issues must remain distinct and active.',
})
export class UpdateIssueRelationInput extends ZodPartialType(
  CreateIssueRelationInput,
  PartialType,
) {}
