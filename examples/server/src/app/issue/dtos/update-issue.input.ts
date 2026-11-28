import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { IssueFieldsInput } from './issue-fields.input.js';

@InputType()
export class UpdateIssueInput extends ZodPartialType(
  IssueFieldsInput,
  PartialType,
) {}
