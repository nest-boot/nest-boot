import { changesSchema, CustomFieldValueInput } from '@nest-boot/custom-field';
import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { IssueFieldsInput } from './issue-fields.input.js';

@InputType()
export class CreateIssueInput extends IssueFieldsInput {
  @Field(() => [CustomFieldValueInput], { nullable: true })
  @ZodField(changesSchema.nullish())
  customFields?: CustomFieldValueInput[] | null;
}
