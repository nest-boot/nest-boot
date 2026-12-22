import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { IssueTriageAction } from '../enums/issue-triage-action.enum.js';

@InputType({
  description: 'A triage decision and any details required by the action.',
})
export class TriageIssueInput {
  @Field(() => IssueTriageAction, {
    description: 'The decision to apply to this issue.',
  })
  @ZodField((z) => z.enum(IssueTriageAction))
  action!: IssueTriageAction;

  @Field(() => Date, {
    nullable: true,
    description: 'Future UTC deadline, required only for SNOOZE.',
  })
  @ZodField((z) => z.date().nullish())
  until?: Date | null;

  @Field(() => ID, {
    nullable: true,
    description: 'The original issue UUID, required only for DUPLICATE.',
  })
  @ZodField(uuidIdSchema.nullish())
  relatedIssueId?: string | null;
}
