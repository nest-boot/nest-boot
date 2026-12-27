import { type Ref, t } from '@mikro-orm/core';
import {
  Check,
  Entity,
  Enum,
  Index,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, HideField, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';

import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { Issue } from './issue.entity.js';

@ObjectType({
  description:
    'A typed relationship between two issues in the same workspace, with `issue` as the source and `relatedIssue` as the target. For `BLOCKS`, the source blocks the target; for `DUPLICATE`, the source is a duplicate of the target. `RELATED` links are non-directional, so read both `relations` and `inverseRelations` to inspect all links on an issue.',
})
@Entity()
@Check({
  name: 'issue_relation_distinct_issues_check',
  expression: 'issue_id <> related_issue_id',
})
@Check({
  name: 'issue_relation_symmetric_order_check',
  expression: "type <> 'RELATED' or issue_id < related_issue_id",
})
@Unique({ properties: ['issue', 'workspace', 'relatedIssue', 'type'] })
@Unique({ properties: ['issue', 'workspace'], where: "type = 'DUPLICATE'" })
@Index({ properties: ['relatedIssue', 'workspace'] })
export class IssueRelation extends mixinWorkspace(mixinAudit(BaseEntity)) {
  // Source attachment ID → original attachment ID. Equal IDs mean the link moved.
  @HideField()
  @Property({ type: t.json, hidden: true, nullable: true })
  attachmentTransfers: Record<string, string> | null = null;

  @Field(() => IssueRelationType, {
    description:
      'How `issue` relates to `relatedIssue`: `BLOCKS`, `DUPLICATE`, or `RELATED`.',
  })
  @Enum(() => IssueRelationType)
  type!: IssueRelationType;

  @WorkspaceManyToOne(() => Issue, {
    foreignKeyName: 'issue_relation_workspace_issue_foreign',
    deleteRule: 'cascade',
  })
  issue!: Ref<Issue>;

  @WorkspaceManyToOne(() => Issue, {
    foreignKeyName: 'issue_relation_workspace_related_issue_foreign',
    deleteRule: 'cascade',
  })
  relatedIssue!: Ref<Issue>;
}
