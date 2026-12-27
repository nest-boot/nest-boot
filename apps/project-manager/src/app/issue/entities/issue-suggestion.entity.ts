import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Check,
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import {
  mixinWorkspace,
  WorkspaceManyToOne,
  WorkspaceMember,
} from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, HideField, Int, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';

import { IssueSuggestionStatus } from '../enums/issue-suggestion-status.enum.js';
import { IssueSuggestionType } from '../enums/issue-suggestion-type.enum.js';
import type { SuggestionReason } from '../schemas/issue-suggestion.schema.js';
import { Issue } from './issue.entity.js';

@Entity()
@ObjectType({ description: 'A single proposed change to a workspace issue.' })
@Check({
  name: 'issue_suggestion_score_check',
  expression: 'score between 0 and 100',
})
@Check({
  name: 'issue_suggestion_target_check',
  expression: `
  num_nonnulls(suggested_assignee_id, suggested_project_id, suggested_label_id, suggested_issue_id) = 1 and
  case type
    when 'ASSIGNEE' then suggested_assignee_id is not null
    when 'PROJECT' then suggested_project_id is not null
    when 'LABEL' then suggested_label_id is not null
    else suggested_issue_id is not null and suggested_issue_id <> issue_id
  end`,
})
@Index({ properties: ['workspace', 'issue', 'status'] })
@Unique({
  properties: ['issue', 'type', 'suggestedAssignee'],
  where: "status = 'ACTIVE' and suggested_assignee_id is not null",
})
@Unique({
  properties: ['issue', 'type', 'suggestedProject'],
  where: "status = 'ACTIVE' and suggested_project_id is not null",
})
@Unique({
  properties: ['issue', 'type', 'suggestedLabel'],
  where: "status = 'ACTIVE' and suggested_label_id is not null",
})
@Unique({
  properties: ['issue', 'type', 'suggestedIssue'],
  where: "status = 'ACTIVE' and suggested_issue_id is not null",
})
export class IssueSuggestion extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @WorkspaceManyToOne(() => Issue, { deleteRule: 'cascade' })
  issue!: Ref<Issue>;

  @Field(() => IssueSuggestionType, {
    description: 'The change proposed for the issue.',
  })
  @Enum(() => IssueSuggestionType)
  type!: IssueSuggestionType;

  @Field(() => Int, {
    description:
      'Recommendation strength from 0 to 100. Higher scores appear first.',
  })
  @Property({ type: t.integer })
  score!: number;

  @Field(() => IssueSuggestionStatus, {
    description: 'The shared review status.',
  })
  @Enum(() => IssueSuggestionStatus)
  status: Opt<IssueSuggestionStatus> = IssueSuggestionStatus.ACTIVE;

  @Field(() => Boolean, {
    description: 'Whether the workspace applied this change during generation.',
  })
  @Property({ type: t.boolean, default: false })
  autoApplied: Opt<boolean> = false;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  reviewedBy: Ref<WorkspaceMember> | null = null;

  @Field(() => Date, {
    description: 'When this suggestion entered the current status.',
  })
  @Property({ type: t.datetime, length: 3 })
  statusChangedAt: Opt<Date> = new Date();

  @Field(() => String, {
    nullable: true,
    description:
      'Optional feedback from the reviewer who dismissed this suggestion.',
  })
  @Property({ type: t.text, nullable: true })
  dismissalReason: string | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'cascade',
  })
  suggestedAssignee: Ref<WorkspaceMember> | null = null;

  @WorkspaceManyToOne(() => Project, { nullable: true, deleteRule: 'cascade' })
  suggestedProject: Ref<Project> | null = null;

  @WorkspaceManyToOne(() => IssueLabel, {
    nullable: true,
    deleteRule: 'cascade',
  })
  suggestedLabel: Ref<IssueLabel> | null = null;

  @WorkspaceManyToOne(() => Issue, { nullable: true, deleteRule: 'cascade' })
  suggestedIssue: Ref<Issue> | null = null;

  @HideField()
  @Property({ type: t.json })
  reasons!: SuggestionReason[];
}
