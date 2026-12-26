import { Collection, type Ref, t } from '@mikro-orm/core';
import {
  Check,
  Entity,
  Index,
  ManyToMany,
  ManyToOne,
  OneToMany,
  Property,
} from '@mikro-orm/decorators/legacy';
import {
  mixinWorkspace,
  WorkspaceManyToOne,
  WorkspaceMember,
} from '@nest-boot/auth';
import { mixinCustomFields } from '@nest-boot/custom-field';
import { BaseEntity, SearchableProperty } from '@nest-boot/database';
import {
  Field,
  GraphQLDate,
  HideField,
  Int,
  ObjectType,
} from '@nest-boot/graphql';

import type { ProjectAttachment } from '@/app/attachment/entities/project-attachment.entity.js';
import { mixinArchive } from '@/app/common/utils/mixin-archive.util.js';
import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { mixinTrash } from '@/app/common/utils/mixin-trash.util.js';
import type { Issue } from '@/app/issue/entities/issue.entity.js';
import type { ProjectComment } from '@/app/project-comment/entities/project-comment.entity.js';
import { ProjectLabel } from '@/app/project-label/entities/project-label.entity.js';
import { ProjectStatus } from '@/app/project-status/entities/project-status.entity.js';

import type { ProjectHistory } from './project-history.entity.js';

@ObjectType({
  description:
    'A group of issues in a workspace that work toward a shared outcome, supporting custom fields, archiving, and trash recovery.',
})
@Entity()
@Index({ properties: ['workspace', 'status'] })
@Index({ properties: ['workspace', 'leader'] })
@Check({
  name: 'project_priority_check',
  expression: 'priority between 0 and 3',
})
export class Project extends mixinCustomFields(
  mixinTrash(mixinArchive(mixinWorkspace(mixinAudit(BaseEntity)))),
) {
  @Field(() => String, {
    description: 'The name of the project.',
  })
  @Property({ type: t.text })
  name!: string;

  @Field(() => String, {
    nullable: true,
    description:
      'The project description in Markdown with embedded workspace file URLs signed on read, or null if no description is stored.',
  })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @Field(() => GraphQLDate, {
    nullable: true,
    description:
      'The planned start date in YYYY-MM-DD format, or null if unset.',
  })
  @Property({ type: t.date, nullable: true })
  startDate: string | null = null;

  @Field(() => GraphQLDate, {
    nullable: true,
    description:
      'The target completion date in YYYY-MM-DD format, or null if unset.',
  })
  @Property({ type: t.date, nullable: true })
  targetDate: string | null = null;

  @Field(() => Int, {
    nullable: true,
    description:
      'Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Null means no priority.',
  })
  @Property({ type: t.integer, nullable: true })
  priority: number | null = null;

  @WorkspaceManyToOne(() => ProjectStatus, {
    foreignKeyName: 'project_workspace_status_foreign',
  })
  status!: Ref<ProjectStatus>;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  leader: Ref<WorkspaceMember> | null = null;

  @ManyToMany({
    entity: () => ProjectLabel,
    pivotTable: 'project_label_assignment',
    index: true,
    joinColumn: 'project_id',
    inverseJoinColumn: 'label_id',
    hidden: true,
  })
  labels = new Collection<ProjectLabel>(this);

  @ManyToMany({
    entity: () => WorkspaceMember,
    pivotTable: 'project_member',
    index: true,
    joinColumn: 'project_id',
    inverseJoinColumn: 'member_id',
    hidden: true,
  })
  members = new Collection<WorkspaceMember>(this);

  @SearchableProperty({
    properties: ['name', 'description'],
    nullable: true,
  })
  @HideField()
  searchableText: string | null = null;

  @OneToMany<ProjectAttachment, Project>({
    type: 'ProjectAttachment',
    mappedBy: 'project',
    hidden: true,
  })
  attachments = new Collection<ProjectAttachment>(this);

  @OneToMany<ProjectComment, Project>({
    type: 'ProjectComment',
    mappedBy: 'project',
    hidden: true,
  })
  comments = new Collection<ProjectComment>(this);

  @OneToMany<ProjectHistory, Project>({
    type: 'ProjectHistory',
    mappedBy: 'source',
    hidden: true,
  })
  history = new Collection<ProjectHistory>(this);

  @OneToMany<Issue, Project>({
    type: 'Issue',
    mappedBy: 'project',
    hidden: true,
  })
  issues = new Collection<Issue>(this);
}
