import type { Opt, Ref } from '@mikro-orm/core';
import { Entity, ManyToOne } from '@mikro-orm/decorators/legacy';
import { WorkspaceMember } from '@nest-boot/auth';
import { HasCustomFields } from '@nest-boot/custom-field';
import { Field, GraphQLDate, ID, Int, ObjectType } from '@nest-boot/graphql';
import { createHistoryEntity } from '@nest-boot/history';

import { MEMBER_ID_DEFAULT } from '@/app/common/constants/audit.constants.js';

import { Issue } from './issue.entity.js';

@ObjectType({
  implements: () => [HasCustomFields],
  description:
    'A read-only snapshot of an issue at the time of a recorded change.',
})
@Entity()
export class IssueHistory extends createHistoryEntity(Issue, {
  exclude: ['lastModifiedAt', 'lastModifiedBy', 'trashSourceId'],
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

  @Field(() => Int, {
    description: 'Workspace issue number at the time of the change.',
  })
  declare readonly number: number;

  @Field(() => String, {
    description: 'Issue title at the time of the change.',
  })
  declare readonly title: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Stored Markdown description at the time of the change, or null.',
  })
  declare readonly description: string | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Recorded priority, from 0 (urgent) to 3 (low), or null.',
  })
  declare readonly priority: number | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Recorded estimate in points, or null.',
  })
  declare readonly estimate: number | null;

  @Field(() => GraphQLDate, {
    nullable: true,
    description: 'Recorded due date, or null.',
  })
  declare readonly dueDate: string | null;

  @Field(() => Date, {
    nullable: true,
    description: 'Recorded time the issue entered a started status, or null.',
  })
  declare readonly startedAt: Date | null;

  @Field(() => Date, {
    nullable: true,
    description: 'Recorded completion time, or null.',
  })
  declare readonly completedAt: Date | null;

  @Field(() => Date, {
    nullable: true,
    description: 'Recorded cancellation time, or null.',
  })
  declare readonly canceledAt: Date | null;

  @Field(() => Date, {
    nullable: true,
    description: 'Recorded triage snooze deadline, in UTC, or null.',
  })
  declare readonly triageSnoozedUntil: Date | null;

  @Field(() => String, {
    description: 'Manual sort position at the time of the change.',
  })
  declare readonly position: string;

  @Field(() => String, {
    nullable: true,
    description: 'Manual sort position under the parent issue, or null.',
  })
  declare readonly subIssuePosition: string | null;

  @Field(() => ID, {
    description: 'UUID of the issue status at the time of the change.',
  })
  get statusId(): string {
    return this.status.id;
  }

  @Field(() => ID, {
    nullable: true,
    description: 'UUID of the project at the time of the change, or null.',
  })
  get projectId(): string | null {
    return this.project?.id ?? null;
  }

  @Field(() => ID, {
    nullable: true,
    description: 'UUID of the parent issue at the time of the change, or null.',
  })
  get parentId(): string | null {
    return this.parent?.id ?? null;
  }

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
    defaultRaw: MEMBER_ID_DEFAULT,
  })
  actor: Ref<WorkspaceMember> | null = null;
}
