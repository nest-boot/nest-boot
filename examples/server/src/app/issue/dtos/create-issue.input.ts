import { mixinCustomFieldsInput } from '@nest-boot/custom-field';
import { InputType } from '@nest-boot/graphql';

import { IssueFieldsInput } from './issue-fields.input.js';

@InputType()
export class CreateIssueInput extends mixinCustomFieldsInput(
  IssueFieldsInput,
) {}
