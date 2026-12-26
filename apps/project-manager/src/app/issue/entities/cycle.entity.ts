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
import {
  Field,
  GraphQLDate,
  HideField,
  Int,
  ObjectType,
} from '@nest-boot/graphql';

@ObjectType({
  description: 'A recurring period for planning issues in a workspace.',
})
@Entity()
@Unique({ properties: ['workspace', 'number'] })
@Index({ properties: ['closedAt', 'endDate'] })
@Check({
  name: 'cycle_duration_check',
  expression: 'end_date >= start_date and duration_weeks between 1 and 8',
})
export class Cycle extends mixinWorkspace(BaseEntity) {
  @Field(() => Int, {
    description: 'Sequential workspace cycle number, starting at one.',
  })
  @Property({ type: t.integer })
  number!: number;

  @Field(() => String, { nullable: true, description: 'Optional cycle name.' })
  @Property({ type: t.string, length: 120, nullable: true })
  name: string | null = null;

  @Field(() => String, {
    nullable: true,
    description: 'Optional cycle focus and goals.',
  })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @Field(() => Int, {
    description:
      'Scheduled duration in weeks before individual date adjustments.',
  })
  @Property({ type: t.integer })
  durationWeeks!: number;

  @Field(() => Date, {
    nullable: true,
    description: 'Time the cycle was archived and detached from its issues.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  archivedAt: Date | null = null;

  // Effective start, including same-day restarts. Null until the start runs.
  @HideField()
  @Property({ type: t.datetime, length: 3, nullable: true })
  startedAt: Date | null = null;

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
      'When the cycle was closed by the scheduler or a workspace action.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  closedAt: Date | null = null;
}
