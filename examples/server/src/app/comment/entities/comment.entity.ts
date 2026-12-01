import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  Index,
  ManyToOne,
  Property,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, ID, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { createDeleteFileReferencesTrigger } from '@/app/file/utils/create-delete-file-references-trigger.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

const issueMatchesWorkspace = `exists (select 1 from public.issue
  where issue.id = comment.issue_id and issue.workspace_id = comment.workspace_id)`;

@ObjectType()
@Entity({
  triggers: [createDeleteFileReferencesTrigger()],
  policies: [
    {
      name: 'comment_issue_scope',
      type: 'restrictive',
      roles: ['authenticated'],
      using: issueMatchesWorkspace,
      check: issueMatchesWorkspace,
    },
  ],
})
@Index({ properties: ['issue', 'createdAt'] })
export class Comment extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @Field(() => ID)
  declare id: Opt<string>;

  @Field(() => String)
  @Property({ type: t.text })
  body!: string;

  @ManyToOne(() => Issue, { ref: true, deleteRule: 'cascade' })
  issue!: Ref<Issue>;

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;
}
