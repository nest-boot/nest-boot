import { type Ref } from '@mikro-orm/core';
import { Entity, Index, ManyToOne, Unique } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { IssueLabel } from './issue-label.entity.js';

@Entity({ tableName: 'issue_label' })
@Unique({ properties: ['issue', 'label'] })
@Index({ properties: ['label'] })
export class IssueLabelAssignment extends mixinWorkspace(BaseEntity) {
  @ManyToOne(() => Issue, {
    ref: true,
    joinColumns: ['issue_id', 'workspace_id'],
    columnTypes: ['uuid', 'uuid'],
    referencedColumnNames: ['id', 'workspace_id'],
    ownColumns: ['issue_id'],
    foreignKeyName: 'issue_label_workspace_issue_foreign',
    deleteRule: 'cascade',
    updateRule: 'no action',
  })
  issue!: Ref<Issue>;

  @ManyToOne(() => IssueLabel, {
    ref: true,
    joinColumns: ['label_id', 'workspace_id'],
    columnTypes: ['uuid', 'uuid'],
    referencedColumnNames: ['id', 'workspace_id'],
    ownColumns: ['label_id'],
    foreignKeyName: 'issue_label_workspace_label_foreign',
    deleteRule: 'cascade',
    updateRule: 'no action',
  })
  label!: Ref<IssueLabel>;
}
