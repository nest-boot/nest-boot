import { type Ref, t } from '@mikro-orm/core';
import { Entity, Index, Property } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity, SearchableProperty } from '@nest-boot/database';
import { HasWorkspaceFileReferences } from '@nest-boot/file';
import { Field, HideField, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

@ObjectType({
  implements: () => [HasWorkspaceFileReferences],
  description:
    'A Markdown discussion message posted on an issue in a workspace.',
})
@Entity()
@Index({ properties: ['issue', 'workspace', 'createdAt'] })
export class Comment extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @Field(() => String, {
    description:
      'The comment’s message body in Markdown, with embedded workspace file URLs signed on read.',
  })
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
