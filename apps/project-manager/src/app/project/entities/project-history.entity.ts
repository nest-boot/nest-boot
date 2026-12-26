import type { Opt, Ref } from '@mikro-orm/core';
import { Entity, ManyToOne } from '@mikro-orm/decorators/legacy';
import { WorkspaceMember } from '@nest-boot/auth';
import { HasCustomFields } from '@nest-boot/custom-field';
import { Field, GraphQLDate, ID, Int, ObjectType } from '@nest-boot/graphql';
import { createHistoryEntity } from '@nest-boot/history';

import { MEMBER_ID_DEFAULT } from '@/app/common/constants/audit.constants.js';

import { Project } from './project.entity.js';

@ObjectType({
  implements: () => [HasCustomFields],
  description:
    'A read-only snapshot of a project at the time of a recorded change.',
})
@Entity()
export class ProjectHistory extends createHistoryEntity(Project, {
  exclude: ['lastModifiedAt', 'lastModifiedBy'],
}) {
  @Field(() => ID, { description: 'The unique ID of this snapshot.' })
  declare id: Opt<string>;

  @Field(() => Date, {
    description: 'When this snapshot was recorded, in UTC.',
  })
  declare createdAt: Opt<Date>;

  @Field(() => [String], {
    description:
      'Names of tracked properties in this update. Creation lists all tracked properties.',
  })
  declare readonly changedFields: string[];

  @Field(() => String, {
    description: 'The project name at the time of the change.',
  })
  declare readonly name: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Stored Markdown description at the time of the change, or null.',
  })
  declare readonly description: string | null;

  @Field(() => GraphQLDate, {
    nullable: true,
    description: 'Recorded planned start date, or null.',
  })
  declare readonly startDate: string | null;

  @Field(() => GraphQLDate, {
    nullable: true,
    description: 'Recorded target completion date, or null.',
  })
  declare readonly targetDate: string | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Recorded priority, from 0 (urgent) to 3 (low), or null.',
  })
  declare readonly priority: number | null;

  @Field(() => ID, {
    description: 'UUID of the project status at the time of the change.',
  })
  get statusId(): string {
    return this.status.id;
  }

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
    defaultRaw: MEMBER_ID_DEFAULT,
  })
  actor: Ref<WorkspaceMember> | null = null;
}
