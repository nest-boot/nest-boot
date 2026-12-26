import { Collection, type Ref, t } from '@mikro-orm/core';
import {
  Check,
  Entity,
  Index,
  ManyToMany,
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
import { mixinCustomFields } from '@nest-boot/custom-field';
import {
  BaseEntity,
  mixinPosition,
  SearchableProperty,
} from '@nest-boot/database';
import {
  Field,
  GraphQLDate,
  HideField,
  Int,
  ObjectType,
} from '@nest-boot/graphql';

import type { IssueAttachment } from '@/app/attachment/entities/issue-attachment.entity.js';
import { mixinArchive } from '@/app/common/utils/mixin-archive.util.js';
import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { mixinTrash } from '@/app/common/utils/mixin-trash.util.js';
import type { IssueComment } from '@/app/issue-comment/entities/issue-comment.entity.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';

import { Cycle } from './cycle.entity.js';
import type { IssueHistory } from './issue-history.entity.js';

@ObjectType({
  description:
    'A work item in a workspace with a title, issue status, and optional assignee, project, parent issue, labels, and custom fields.',
})
@Entity()
@Check({ name: 'issue_priority_check', expression: 'priority between 0 and 3' })
@Check({
  name: 'issue_estimate_check',
  expression: 'estimate is null or (estimate >= 0 and estimate <= 64)',
})
@Check({
  name: 'issue_lifecycle_timestamps_check',
  expression: 'not (completed_at is not null and canceled_at is not null)',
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
@Index({ properties: ['workspace', 'status', 'triageSnoozedUntil'] })
@Index({ properties: ['parent', 'workspace'] })
@Unique({ properties: ['parent', 'workspace', 'subIssuePosition'] })
@Unique({ properties: ['workspace', 'number'] })
@Unique({ properties: ['workspace', 'position'] })
export class Issue extends mixinCustomFields(
  mixinPosition(
    mixinTrash(mixinArchive(mixinWorkspace(mixinAudit(BaseEntity)))),
  ),
) {
  @HideField()
  @Property({ type: t.uuid, nullable: true })
  trashSourceId: string | null = null;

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
    description: 'Stored estimate from 0 to 64. Null means unestimated.',
  })
  @Property({ type: t.integer, nullable: true })
  estimate: number | null = null;

  @Field(() => GraphQLDate, {
    nullable: true,
    description: 'The issue due date in YYYY-MM-DD format, or null if unset.',
  })
  @Property({ type: t.date, nullable: true })
  dueDate: string | null = null;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the issue entered a started status, in UTC. Null if completed without a recorded start. Cleared when moved back to triage, backlog, or an unstarted status.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  startedAt: Date | null = null;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the issue entered a completed issue status, in UTC. Null when the issue is not in a completed status.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  completedAt: Date | null = null;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the issue entered a canceled or duplicate issue status, in UTC. Cleared when moved out of those status categories.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  canceledAt: Date | null = null;

  @Field(() => Date, {
    nullable: true,
    description:
      'UTC time when this issue returns to the triage inbox. Past timestamps are no longer snoozed.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  triageSnoozedUntil: Date | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  assignee: Ref<WorkspaceMember> | null = null;

  @WorkspaceManyToOne(() => Cycle, {
    foreignKeyName: 'issue_workspace_cycle_foreign',
    nullable: true,
    index: true,
    deleteRule: 'no action',
  })
  cycle: Ref<Cycle> | null = null;

  @WorkspaceManyToOne(() => Project, {
    foreignKeyName: 'issue_workspace_project_foreign',
    nullable: true,
    deleteRule: 'no action',
  })
  project: Ref<Project> | null = null;

  @WorkspaceManyToOne(() => IssueStatus, {
    foreignKeyName: 'issue_workspace_status_foreign',
  })
  status!: Ref<IssueStatus>;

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

  @ManyToMany({
    entity: () => IssueLabel,
    pivotTable: 'issue_label_assignment',
    index: true,
    joinColumn: 'issue_id',
    inverseJoinColumn: 'label_id',
    hidden: true,
  })
  labels = new Collection<IssueLabel>(this);

  @OneToMany<IssueAttachment, Issue>({
    type: 'IssueAttachment',
    mappedBy: 'issue',
    hidden: true,
  })
  attachments = new Collection<IssueAttachment>(this);

  @OneToMany<IssueComment, Issue>({
    type: 'IssueComment',
    mappedBy: 'issue',
    hidden: true,
  })
  comments = new Collection<IssueComment>(this);

  @OneToMany<IssueHistory, Issue>({
    type: 'IssueHistory',
    mappedBy: 'source',
    hidden: true,
  })
  history = new Collection<IssueHistory>(this);

  @OneToMany(() => Issue, 'parent', { hidden: true })
  subIssues = new Collection<Issue>(this);
}
