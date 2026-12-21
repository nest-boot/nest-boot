import { type Ref } from '@mikro-orm/core';
import { Entity, Index, Unique } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { IssueLabel } from './issue-label.entity.js';

@Entity({ tableName: 'issue_label' })
@Unique({ properties: ['issue', 'workspace', 'label'] })
@Index({ properties: ['label', 'workspace'] })
export class IssueLabelAssignment extends mixinWorkspace(BaseEntity) {
  @WorkspaceManyToOne(() => Issue, {
    foreignKeyName: 'issue_label_workspace_issue_foreign',
    deleteRule: 'cascade',
  })
  issue!: Ref<Issue>;

  @WorkspaceManyToOne(() => IssueLabel, {
    foreignKeyName: 'issue_label_workspace_label_foreign',
    deleteRule: 'cascade',
  })
  label!: Ref<IssueLabel>;
}
