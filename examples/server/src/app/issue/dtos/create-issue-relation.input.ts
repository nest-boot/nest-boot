import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { IssueRelationType } from '../enums/issue-relation-type.enum.js';

@InputType({
  description:
    'The relationship to establish between two distinct active issues in the workspace. Creating a `DUPLICATE` relation also transitions the source issue into a duplicate or canceled workflow state.',
})
export class CreateIssueRelationInput {
  @Field(() => ID, {
    description:
      'UUID of the source issue. For `BLOCKS`, this issue blocks `relatedIssueId`; for `DUPLICATE`, this is the duplicate issue.',
  })
  @ZodField(uuidIdSchema)
  issueId!: string;

  @Field(() => ID, {
    description:
      'UUID of the target issue. Must differ from `issueId`. For `BLOCKS`, this issue is blocked by `issueId`; for `DUPLICATE`, this is the canonical original issue.',
  })
  @ZodField(uuidIdSchema)
  relatedIssueId!: string;

  @Field(() => IssueRelationType, {
    description:
      'How `issueId` relates to `relatedIssueId`: `BLOCKS`, `DUPLICATE`, or `RELATED`.',
  })
  @ZodField((z) => z.enum(IssueRelationType))
  type!: IssueRelationType;
}
