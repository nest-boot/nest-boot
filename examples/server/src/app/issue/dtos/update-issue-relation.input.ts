import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { CreateIssueRelationInput } from './create-issue-relation.input.js';

@InputType()
export class UpdateIssueRelationInput extends ZodPartialType(
  CreateIssueRelationInput,
  PartialType,
) {}
