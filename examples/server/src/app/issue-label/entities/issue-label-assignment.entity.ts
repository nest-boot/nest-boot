import { type Ref } from '@mikro-orm/core';
import { Entity, Index, ManyToOne, Unique } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { IssueLabel } from './issue-label.entity.js';

const relatedResourcesMatch = `
  exists (select 1 from public.issue
    where issue.id = issue_label.issue_id and issue.workspace_id = issue_label.workspace_id)
  and exists (select 1 from public.label
    where label.id = issue_label.label_id and label.workspace_id = issue_label.workspace_id)`;

@Entity({
  tableName: 'issue_label',
  policies: [
    {
      name: 'issue_label_workspace_scope',
      type: 'restrictive',
      roles: ['authenticated'],
      using: relatedResourcesMatch,
      check: relatedResourcesMatch,
    },
  ],
})
@Unique({ properties: ['issue', 'label'] })
@Index({ properties: ['label'] })
export class IssueLabelAssignment extends mixinWorkspace(BaseEntity) {
  @ManyToOne(() => Issue, { ref: true, deleteRule: 'cascade' })
  issue!: Ref<Issue>;

  @ManyToOne(() => IssueLabel, {
    ref: true,
    deleteRule: 'cascade',
  })
  label!: Ref<IssueLabel>;
}
