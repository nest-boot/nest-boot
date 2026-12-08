import { type Ref } from '@mikro-orm/core';
import {
  Check,
  Entity,
  Enum,
  Index,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';

import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { Issue } from './issue.entity.js';

@ObjectType()
@Entity()
@Check({
  name: 'issue_relation_distinct_issues_check',
  expression: 'issue_id <> related_issue_id',
})
@Check({
  name: 'issue_relation_symmetric_order_check',
  expression: "type <> 'RELATES_TO' or issue_id < related_issue_id",
})
@Unique({ properties: ['issue', 'relatedIssue', 'type'] })
@Unique({ properties: ['issue'], where: "type = 'DUPLICATE_OF'" })
@Index({ properties: ['relatedIssue'] })
export class IssueRelation extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @Field(() => IssueRelationType)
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
