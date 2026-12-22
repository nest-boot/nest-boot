import { t } from '@mikro-orm/core';
import {
  Check,
  Entity,
  Index,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, GraphQLDate, Int, ObjectType } from '@nest-boot/graphql';

@ObjectType({
  description: 'A recurring period for planning issues in a workspace.',
})
@Entity()
@Unique({ properties: ['workspace', 'number'] })
@Index({ properties: ['closedAt', 'endDate'] })
@Check({
  name: 'cycle_duration_check',
  expression:
    'end_date = start_date + (duration_weeks * 7 - 1) and duration_weeks between 1 and 8',
})
export class Cycle extends mixinWorkspace(BaseEntity) {
  @Field(() => Int, {
    description: 'Sequential workspace cycle number, starting at one.',
  })
  @Property({ type: t.integer })
  number!: number;

  @Field(() => Int, {
    description: 'Number of weeks in this cycle, from one to eight.',
  })
  @Property({ type: t.integer })
  durationWeeks!: number;

  @Field(() => GraphQLDate, {
    description: 'First day in the workspace time zone.',
  })
  @Property({ type: t.date })
  startDate!: string;

  @Field(() => GraphQLDate, {
    description: 'Last day, inclusive, in the workspace time zone.',
  })
  @Property({ type: t.date })
  endDate!: string;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the worker finished rolling open issues into the next cycle, or null before rollover.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  closedAt: Date | null = null;
}
