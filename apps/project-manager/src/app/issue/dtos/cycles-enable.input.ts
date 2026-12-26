import {
  calendarDateSchema,
  Field,
  GraphQLDate,
  InputType,
  Int,
} from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

@InputType({
  description: 'Start a repeating cycle schedule for the current workspace.',
})
export class CyclesEnableInput {
  @Field(() => GraphQLDate, {
    description:
      'First day of the new schedule, today or within the next year in the workspace time zone.',
  })
  @ZodField(calendarDateSchema)
  startDate!: string;

  @Field(() => Int, {
    description: 'Number of weeks per cycle, from one to eight.',
  })
  @ZodField((z) => z.number().int().min(1).max(8))
  durationWeeks!: number;
}
