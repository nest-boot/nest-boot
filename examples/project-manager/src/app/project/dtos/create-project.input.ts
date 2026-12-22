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
  description:
    'The details for creating a new project in the current workspace.',
})
export class CreateProjectInput extends mixinCustomFieldsInput() {
  @Field(() => String, {
    description: 'The project name, trimmed and between 1 and 120 characters.',
  })
  @ZodField((z) => z.string().trim().min(1).max(120))
  name!: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Optional Markdown description of the project, trimmed and up to 5,000 characters. Pass null to clear.',
  })
  @ZodField((z) => z.string().trim().max(5000).nullable().optional())
  description?: string | null;

  @Field(() => GraphQLDate, {
    nullable: true,
    description:
      'The planned start date in YYYY-MM-DD format. Pass null to clear it.',
  })
  @ZodField(calendarDateSchema.nullish())
  startDate?: string | null;

  @Field(() => GraphQLDate, {
    nullable: true,
    description:
      'The target completion date in YYYY-MM-DD format. Pass null to clear it.',
  })
  @ZodField(calendarDateSchema.nullish())
  targetDate?: string | null;

  @Field(() => Int, {
    nullable: true,
    description:
      'Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Pass null to clear it.',
  })
  @ZodField(() => prioritySchema.nullish())
  priority?: number | null;

  @Field(() => ID, {
    nullable: true,
    description:
      'UUID of an active project status in this workspace. On creation, omission uses the first active backlog status.',
  })
  @ZodField(uuidIdSchema.optional())
  statusId?: string;

  @Field(() => ID, {
    nullable: true,
    description:
      'Active workspace member leading the project. A leader is also a project member. Pass null to clear the leadership role.',
  })
  @ZodField(uuidIdSchema.nullish())
  leaderId?: string | null;

  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- This list contains GraphQL IDs even though the field ends in a verb.
  @Field(() => [ID], {
    nullable: true,
    description:
      'Up to 100 active workspace member IDs to add. Existing members are ignored.',
  })
  @ZodField(uuidIdSchema.array().max(100).optional())
  memberIdsToAdd?: string[];

  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- This list contains GraphQL IDs even though the field ends in a verb.
  @Field(() => [ID], {
    nullable: true,
    description:
      'Workspace project label IDs to add. Up to 100 labels can be assigned.',
  })
  @ZodField(uuidIdSchema.array().max(100).optional())
  labelIdsToAdd?: string[];
}
