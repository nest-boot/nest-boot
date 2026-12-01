import { type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  Index,
  ManyToOne,
  Property,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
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

  @ManyToOne(() => Issue, {
    ref: true,
    joinColumns: ['issue_id', 'workspace_id'],
    columnTypes: ['uuid', 'uuid'],
    referencedColumnNames: ['id', 'workspace_id'],
    ownColumns: ['issue_id'],
    foreignKeyName: 'comment_workspace_issue_foreign',
    deleteRule: 'cascade',
    updateRule: 'no action',
  })
  issue!: Ref<Issue>;
}
