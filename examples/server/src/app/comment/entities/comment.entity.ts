import { type Ref, t } from '@mikro-orm/core';
import { Entity, Index, Property } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity, SearchableProperty } from '@nest-boot/database';
import { Field, HideField, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

@ObjectType()
@Entity()
@Index({ properties: ['issue', 'createdAt'] })
export class Comment extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @Field(() => String)
  @Property({ type: t.text })
  body!: string;

  @SearchableProperty({
    properties: 'body',
    nullable: true,
  })
  @HideField()
  searchableBody: string | null = null;

  @WorkspaceManyToOne(() => Issue, {
    foreignKeyName: 'comment_workspace_issue_foreign',
    deleteRule: 'cascade',
  })
  issue!: Ref<Issue>;
}
