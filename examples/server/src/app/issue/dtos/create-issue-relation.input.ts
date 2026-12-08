import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { CreateIssueRelationType } from '../enums/create-issue-relation-type.enum.js';

@InputType()
export class CreateIssueRelationInput {
  @Field(() => ID)
  @ZodField(uuidIdSchema)
  issueId!: string;

  @Field(() => ID)
  @ZodField(uuidIdSchema)
  relatedIssueId!: string;

  @Field(() => CreateIssueRelationType)
  @ZodField((z) => z.enum(CreateIssueRelationType))
  type!: CreateIssueRelationType;
}
