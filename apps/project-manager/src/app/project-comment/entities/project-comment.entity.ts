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
import { Project } from '@/app/project/entities/project.entity.js';

@ObjectType({
  description:
    'A Markdown discussion message posted on a project in a workspace.',
})
@Entity()
@Index({ properties: ['project', 'workspace', 'parent', 'createdAt'] })
export class ProjectComment extends mixinWorkspace(mixinAudit(BaseEntity)) {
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
    formula: (columns: FormulaColumns<ProjectComment>) =>
      `(select 1 from project_comment child
          where child.project_id = ${columns.project}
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

  @WorkspaceManyToOne(() => Project, {
    foreignKeyName: 'project_comment_workspace_project_foreign',
    deleteRule: 'cascade',
  })
  project!: Ref<Project>;

  @WorkspaceManyToOne(() => ProjectComment, { nullable: true })
  parent: Ref<ProjectComment> | null = null;

  @OneToMany(() => ProjectComment, 'parent', { hidden: true })
  children = new Collection<ProjectComment>(this);
}
