import {
  Collection,
  type FormulaColumns,
  type Opt,
  type Ref,
  t,
} from '@mikro-orm/core';
import {
  Entity,
  Index,
  OneToMany,
  Property,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity, SearchableProperty } from '@nest-boot/database';
import { Field, HideField, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

@ObjectType({
  description:
    'A Markdown discussion message posted on an issue in a workspace.',
})
@Entity()
@Index({ properties: ['issue', 'workspace', 'parent', 'createdAt'] })
export class IssueComment extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @Field(() => String, {
    description:
      'The comment’s message body in Markdown, with embedded workspace file URLs signed on read.',
  })
  @Property({ type: t.text })
  body!: string;

  @Field(() => Boolean, {
    description: 'Whether the comment has direct replies.',
  })
  @Property({
    type: t.boolean,
    formula: (columns: FormulaColumns<IssueComment>) =>
      `(select 1 from issue_comment child
          where child.issue_id = ${columns.issue}
            and child.workspace_id = ${columns.workspace}
            and child.parent_id = ${columns.id}
          limit 1) is not null`,
  })
  hasChildren: Opt<boolean> = false;

  @SearchableProperty({
    properties: 'body',
    nullable: true,
  })
  @HideField()
  searchableBody: string | null = null;

  @WorkspaceManyToOne(() => Issue, {
    foreignKeyName: 'issue_comment_workspace_issue_foreign',
    deleteRule: 'cascade',
  })
  issue!: Ref<Issue>;

  @WorkspaceManyToOne(() => IssueComment, { nullable: true })
  parent: Ref<IssueComment> | null = null;

  @OneToMany(() => IssueComment, 'parent', { hidden: true })
  children = new Collection<IssueComment>(this);
}
