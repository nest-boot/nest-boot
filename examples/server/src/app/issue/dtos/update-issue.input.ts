import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { CreateIssueInput } from './create-issue.input.js';

@InputType()
export class UpdateIssueInput extends ZodPartialType(
  CreateIssueInput,
  PartialType,
) {}
