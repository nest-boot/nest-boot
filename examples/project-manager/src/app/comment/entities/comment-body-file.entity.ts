import type { Ref } from '@mikro-orm/core';
import { Entity, Unique } from '@mikro-orm/decorators/legacy';
import { WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { mixinWorkspaceFile } from '@nest-boot/file';

import { Comment } from './comment.entity.js';

@Entity({ tableName: 'comment_body_files' })
@Unique({ properties: ['comment', 'workspace', 'file'] })
export class CommentBodyFile extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Comment, { deleteRule: 'cascade' })
  comment!: Ref<Comment>;
}
