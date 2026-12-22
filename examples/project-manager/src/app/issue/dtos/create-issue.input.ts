import { mixinCustomFieldsInput } from '@nest-boot/custom-field';
import {
  calendarDateSchema,
  Field,
  GraphQLDate,
  ID,
  InputType,
  Int,
} from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { prioritySchema } from '@/app/common/schemas/priority.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType({
  description: 'The details for creating a new issue in the current workspace.',
})
export class CreateIssueInput extends mixinCustomFieldsInput() {
  @Field(() => String, {
    description: 'The issue title, trimmed and between 1 and 240 characters.',
  })
  @ZodField((z) => z.string().trim().min(1).max(240))
  title!: string;

  @Field(() => String, {
    nullable: true,
    description:
      'The issue description in Markdown, up to 100,000 characters. Pass null to clear the description.',
  })
  @ZodField((z) => z.string().max(100_000).nullable().optional())
  description?: string | null;

  @Field(() => ID, {
    nullable: true,
    description:
      'Issue status UUID. Omit on creation to submit to the first active triage status. Omit on update to keep the status.',
  })
  @ZodField(uuidIdSchema.optional())
  statusId?: string;

  @Field(() => ID, {
    nullable: true,
    description:
      'The UUID of an active project in the workspace to associate the issue with, or null for no project.',
  })
  @ZodField(uuidIdSchema.nullable().optional())
  projectId?: string | null;

  @Field(() => ID, {
    nullable: true,
    description:
      'UUID of the current or an upcoming cycle in the workspace, or null to clear it.',
  })
  @ZodField(uuidIdSchema.nullish())
  cycleId?: string | null;

  @Field(() => ID, {
    nullable: true,
    description:
      'The UUID of an active parent issue in the workspace to make this a sub-issue, or null for a top-level issue.',
  })
  @ZodField(uuidIdSchema.nullable().optional())
  parentId?: string | null;

  @Field(() => ID, {
    nullable: true,
    description:
      'The UUID of an active user workspace member assigned to the issue, or null if unassigned.',
  })
  @ZodField(uuidIdSchema.nullable().optional())
  assigneeId?: string | null;

  @Field(() => GraphQLDate, {
    nullable: true,
    description:
      'The issue due date in YYYY-MM-DD format. Pass null to clear it.',
  })
  @ZodField(calendarDateSchema.nullish())
  dueDate?: string | null;

  @Field(() => Int, {
    nullable: true,
    description:
      'Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Pass null to clear it.',
  })
  @ZodField(() => prioritySchema.nullish())
  priority?: number | null;

  @Field(() => Int, {
    nullable: true,
    description:
      'Estimated effort in positive integer points from 1 to 100, or null to leave unestimated.',
  })
  @ZodField((z) => z.number().int().min(1).max(100).nullish())
  estimate?: number | null;

  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- This list contains GraphQL IDs even though the field ends in a verb.
  @Field(() => [ID], {
    nullable: true,
    description:
      'Workspace issue label IDs to add. Up to 100 labels can be assigned.',
  })
  @ZodField(uuidIdSchema.array().max(100).optional())
  labelIdsToAdd?: string[];
}
