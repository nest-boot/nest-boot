import type { Ref } from '@mikro-orm/core';
import { Entity, Unique } from '@mikro-orm/decorators/legacy';
import { WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { mixinWorkspaceFile } from '@nest-boot/file';

import { Issue } from './issue.entity.js';

@Entity({ tableName: 'issue_description_files' })
@Unique({ properties: ['issue', 'workspace', 'file'] })
export class IssueDescriptionFile extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Issue, { deleteRule: 'cascade' })
  issue!: Ref<Issue>;
}
