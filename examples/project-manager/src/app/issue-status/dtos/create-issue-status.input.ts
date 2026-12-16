import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { IssueStatusType } from '../enums/issue-status-type.enum.js';
import { IssueStatusFieldsInput } from './issue-status-fields.input.js';

@InputType({
  description:
    'The name, color, and immutable category for creating a new issue status in the workspace (up to 50 statuses per workspace).',
})
export class CreateIssueStatusInput extends IssueStatusFieldsInput {
  @Field(() => IssueStatusType, {
    description:
      'The lifecycle category for the new issue status. Cannot be changed after creation.',
  })
  @ZodField((z) => z.enum(IssueStatusType))
  type!: IssueStatusType;
}
