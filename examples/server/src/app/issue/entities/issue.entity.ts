import {
  Collection,
  type EntityName,
  type Opt,
  type Ref,
  t,
} from '@mikro-orm/core';
import {
  Check,
  Entity,
  Index,
  ManyToOne,
  OneToMany,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import {
  mixinWorkspace,
  WorkspaceManyToOne,
  WorkspaceMember,
} from '@nest-boot/auth';
import { HasCustomFields, mixinCustomFields } from '@nest-boot/custom-field';
import {
  BaseEntity,
  mixinPosition,
  SearchableProperty,
} from '@nest-boot/database';
import { Field, HideField, Int, ObjectType } from '@nest-boot/graphql';

import { mixinArchive } from '@/app/common/utils/mixin-archive.util.js';
import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { mixinTrash } from '@/app/common/utils/mixin-trash.util.js';
import type { IssueLabelAssignment } from '@/app/issue-label/entities/issue-label-assignment.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';

@ObjectType({ implements: () => [HasCustomFields] })
@Entity()
@Check({
  name: 'issue_estimate_check',
  expression: 'estimate is null or (estimate >= 1 and estimate <= 100)',
})
@Check({
  name: 'issue_lifecycle_timestamps_check',
  expression:
    'not (completed_at is not null and canceled_at is not null) and (completed_at is null or started_at is not null)',
})
@Check({
  name: 'issue_no_self_parent_check',
  expression: 'parent_id is null or parent_id <> id',
})
@Check({
  name: 'issue_sub_issue_position_check',
  expression:
    "(parent_id is null and sub_issue_position is null) or (parent_id is not null and sub_issue_position is not null and sub_issue_position ~ '^[!-~]*[\"-~]$')",
})
@Index({ properties: ['parent'] })
@Unique({ properties: ['parent', 'subIssuePosition'] })
@Unique({ properties: ['workspace', 'number'] })
@Unique({ properties: ['workspace', 'position'] })
export class Issue extends mixinCustomFields(
  mixinPosition(
    mixinTrash(mixinArchive(mixinWorkspace(mixinAudit(BaseEntity)))),
  ),
) {
  @Field(() => Int)
  @Property({ type: t.integer })
  number!: number;

  @Field(() => String)
  @Property({ type: t.string, length: 240 })
  title!: string;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @SearchableProperty({
    properties: ['title', 'description'],
    nullable: true,
  })
  @HideField()
  searchableText: string | null = null;

  @Field(() => Int)
  @Property({ type: t.integer, default: 0 })
  priority: Opt<number> = 0;

  @Field(() => Int, { nullable: true })
  @Property({ type: t.integer, nullable: true })
  estimate: number | null = null;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, length: 3, nullable: true })
  dueAt: Date | null = null;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, length: 3, nullable: true })
  startedAt: Date | null = null;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, length: 3, nullable: true })
  completedAt: Date | null = null;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, length: 3, nullable: true })
  canceledAt: Date | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  assignee: Ref<WorkspaceMember> | null = null;

  @WorkspaceManyToOne(() => Project, {
    foreignKeyName: 'issue_workspace_project_foreign',
    nullable: true,
    deleteRule: 'no action',
  })
  project: Ref<Project> | null = null;

  @WorkspaceManyToOne(() => WorkflowState, {
    foreignKeyName: 'issue_workspace_state_foreign',
  })
  state!: Ref<WorkflowState>;

  @WorkspaceManyToOne(() => Issue, {
    foreignKeyName: 'issue_workspace_parent_foreign',
    nullable: true,
    deleteRule: 'no action',
  })
  parent: Ref<Issue> | null = null;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, collation: 'C', nullable: true })
  subIssuePosition: string | null = null;

  @OneToMany(
    () => 'IssueLabelAssignment' as unknown as EntityName<IssueLabelAssignment>,
    (assignment) => assignment.issue,
    { hidden: true },
  )
  labelAssignments = new Collection<IssueLabelAssignment>(this);
}
