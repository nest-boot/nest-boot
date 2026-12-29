import { Field, ID, InputType, Int } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { prioritySchema } from '@/app/common/schemas/priority.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { IssueTriageAction } from '../enums/issue-triage-action.enum.js';

@InputType({
  description: 'A triage decision and any details required by the action.',
})
export class IssueTriageInput {
  @Field(() => IssueTriageAction, {
    description: 'The decision to apply to this issue.',
  })
  @ZodField((z) => z.enum(IssueTriageAction))
  action!: IssueTriageAction;

  @Field(() => Int, {
    nullable: true,
    description:
      'Priority to set when accepting, from 0 (urgent) to 3 (low). Omit to keep the current priority.',
  })
  @ZodField(prioritySchema.optional())
  priority?: number;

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
