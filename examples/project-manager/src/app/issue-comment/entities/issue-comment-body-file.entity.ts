import type { Ref } from '@mikro-orm/core';
import { Entity, Unique } from '@mikro-orm/decorators/legacy';
import { WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { mixinWorkspaceFile } from '@nest-boot/file';

import { IssueComment } from './issue-comment.entity.js';

@Entity({ tableName: 'issue_comment_body_files' })
@Unique({ properties: ['comment', 'workspace', 'file'] })
export class IssueCommentBodyFile extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => IssueComment, { deleteRule: 'cascade' })
  comment!: Ref<IssueComment>;
}
