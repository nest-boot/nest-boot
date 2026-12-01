import { type Ref, t } from '@mikro-orm/core';
import { Entity, Index, Property } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { createDeleteFileReferencesTrigger } from '@/app/file/utils/create-delete-file-references-trigger.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

@ObjectType()
@Entity({
  triggers: [createDeleteFileReferencesTrigger()],
})
@Index({ properties: ['issue', 'createdAt'] })
export class Comment extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @Field(() => String)
  @Property({ type: t.text })
  body!: string;

  @WorkspaceManyToOne(() => Issue, {
    foreignKeyName: 'comment_workspace_issue_foreign',
    deleteRule: 'cascade',
  })
  issue!: Ref<Issue>;
}
