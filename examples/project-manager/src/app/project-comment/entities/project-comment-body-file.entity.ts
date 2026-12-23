import type { Ref } from '@mikro-orm/core';
import { Entity, Unique } from '@mikro-orm/decorators/legacy';
import { WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { mixinWorkspaceFile } from '@nest-boot/file';

import { ProjectComment } from './project-comment.entity.js';

@Entity({ tableName: 'project_comment_body_files' })
@Unique({ properties: ['comment', 'workspace', 'file'] })
export class ProjectCommentBodyFile extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => ProjectComment, { deleteRule: 'cascade' })
  comment!: Ref<ProjectComment>;
}
