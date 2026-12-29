import { Collection, type Opt, t } from '@mikro-orm/core';
import {
  Entity,
  Enum,
  OneToMany,
  Property,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import {
  BaseEntity,
  mixinPosition,
  SearchableProperty,
} from '@nest-boot/database';
import { Field, HideField, ObjectType } from '@nest-boot/graphql';

import type { Issue } from '@/app/issue/entities/issue.entity.js';

import { IssueStatusType } from '../enums/issue-status-type.enum.js';

@ObjectType({
  description:
    'An issue status in a workspace’s workflow, such as Backlog, Todo, In progress, or Done. Names and colors are customizable, while `type` determines lifecycle behavior and timestamps.',
})
@Entity()
export class IssueStatus extends mixinPosition(mixinWorkspace(BaseEntity)) {
  @Field(() => String, {
    description:
      'The human-readable name of the issue status, case-insensitively unique within the workspace.',
  })
  @Property({ type: t.text })
  name!: string;

  @SearchableProperty({ properties: 'name', nullable: true })
  @HideField()
  searchableName: string | null = null;

  @Field(() => String, {
    description:
      'The display color of the issue status as a 6-digit hexadecimal CSS color, such as `#5E6AD2`.',
  })
  @Property({ type: t.text, default: '#64748b' })
  color: Opt<string> = '#64748b';

  @Field(() => String, {
    nullable: true,
    description:
      'Optional description explaining when issues belong in this issue status. Null if none is set.',
  })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @Field(() => IssueStatusType, {
    description:
      'The immutable workflow category of this status (`TRIAGE`, `BACKLOG`, `UNSTARTED`, `STARTED`, `COMPLETED`, `CANCELED`, or `DUPLICATE`).',
  })
  @Enum(() => IssueStatusType)
  type!: IssueStatusType;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the issue status was archived, in UTC. Null while the issue status is active.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  archivedAt: Date | null = null;

  @OneToMany<Issue, IssueStatus>({
    type: 'Issue',
    mappedBy: 'status',
    hidden: true,
  })
  issues = new Collection<Issue>(this);
}
