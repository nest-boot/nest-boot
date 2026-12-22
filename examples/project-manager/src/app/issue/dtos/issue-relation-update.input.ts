import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { IssueRelationCreateInput } from './issue-relation-create.input.js';

@InputType({
  description:
    'Changes to an existing issue relation’s type or endpoints. Omitted fields keep their current values, and the resulting source and target issues must remain distinct and active.',
})
export class IssueRelationUpdateInput extends ZodPartialType(
  IssueRelationCreateInput,
  PartialType,
) {}
