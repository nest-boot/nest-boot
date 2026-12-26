import {
  calendarDateSchema,
  Field,
  GraphQLDate,
  InputType,
} from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

@InputType({
  description:
    'Changes to cycle details or future dates, including the active cycle end.',
})
export class CycleUpdateInput {
  @Field(() => String, {
    nullable: true,
    description: 'New name, or null to clear.',
  })
  @ZodField((z) => z.string().trim().min(1).max(120).nullish())
  name?: string | null;

  @Field(() => String, {
    nullable: true,
    description: 'New description, or null to clear.',
  })
  @ZodField((z) => z.string().trim().min(1).max(5000).nullish())
  description?: string | null;

  @Field(() => GraphQLDate, {
    nullable: true,
    description:
      'First day in the workspace time zone, today or later and at least two days after the previous start.',
  })
  @ZodField(calendarDateSchema.optional())
  startDate?: string;

  @Field(() => GraphQLDate, {
    nullable: true,
    description: 'Last day inclusive, before the following cycle ends.',
  })
  @ZodField(calendarDateSchema.optional())
  endDate?: string;
}
