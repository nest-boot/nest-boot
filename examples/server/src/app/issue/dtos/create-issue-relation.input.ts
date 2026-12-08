import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { IssueRelationType } from '../enums/issue-relation-type.enum.js';

@InputType()
export class CreateIssueRelationInput {
  @Field(() => ID)
  @ZodField(uuidIdSchema)
  issueId!: string;

  @Field(() => ID)
  @ZodField(uuidIdSchema)
  relatedIssueId!: string;

  @Field(() => IssueRelationType)
  @ZodField((z) => z.enum(IssueRelationType))
  type!: IssueRelationType;
}
