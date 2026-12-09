import { Collection, type EntityName, type Ref, t } from '@mikro-orm/core';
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

@ObjectType({
  implements: () => [HasCustomFields],
  description:
    'A work item in a workspace with a title, workflow state, and optional assignee, project, parent issue, labels, and custom fields.',
})
@Entity()
@Check({ name: 'issue_priority_check', expression: 'priority between 0 and 3' })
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
  @Field(() => Int, {
    description:
      'Sequential issue number unique within the workspace, starting at 1.',
  })
  @Property({ type: t.integer })
  number!: number;

  @Field(() => String, {
    description: 'The issue title shown in lists and headers.',
  })
  @Property({ type: t.string, length: 240 })
  title!: string;

  @Field(() => String, {
    nullable: true,
    description:
      'The issue description in Markdown with embedded workspace file URLs signed on read, or null if no description is stored.',
  })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @SearchableProperty({
    properties: ['title', 'description'],
    nullable: true,
  })
  @HideField()
  searchableText: string | null = null;

  @Field(() => Int, {
    nullable: true,
    description:
      'Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Null means no priority.',
  })
  @Property({ type: t.integer, nullable: true })
  priority: number | null = null;

  @Field(() => Int, {
    nullable: true,
    description:
      'Estimated effort in positive integer points from 1 to 100. Null if the issue has not been estimated.',
  })
  @Property({ type: t.integer, nullable: true })
  estimate: number | null = null;

  @Field(() => Date, {
    nullable: true,
    description: 'When the issue is due, in UTC. Null if no due date is set.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  dueAt: Date | null = null;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the issue first entered a started or completed workflow state, in UTC. Cleared when moved back to triage, backlog, or an unstarted state.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  startedAt: Date | null = null;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the issue entered a completed workflow state, in UTC. Null when the issue is not in a completed state.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  completedAt: Date | null = null;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the issue entered a canceled or duplicate workflow state, in UTC. Cleared when moved out of those state categories.',
  })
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

  @Field(() => String, {
    nullable: true,
    description:
      'Lexicographical sort key ordering this issue among direct sub-issues of the same parent, with lower values first. Null for top-level issues.',
  })
  @Property({ type: t.text, collation: 'C', nullable: true })
  subIssuePosition: string | null = null;

  @OneToMany(
    () => 'IssueLabelAssignment' as unknown as EntityName<IssueLabelAssignment>,
    (assignment) => assignment.issue,
    { hidden: true },
  )
  labelAssignments = new Collection<IssueLabelAssignment>(this);
}
