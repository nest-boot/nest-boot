import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  Index,
  ManyToOne,
  Property,
} from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';
import { Field, ID, ObjectType } from '@nest-boot/graphql';
import { GraphQLJSONObject } from 'graphql-type-json';

import { Audited } from '@/app/common/entities/audited.entity.js';
import { createDeleteFileReferencesTrigger } from '@/app/file/utils/create-delete-file-references-trigger.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

const issueMatchesWorkspace = `exists (select 1 from public.issue
  where issue.id = comment.issue_id and issue.workspace_id = comment.workspace_id)`;

@ObjectType()
@Entity({
  triggers: [createDeleteFileReferencesTrigger()],
  policies: [
    workspaceScopePolicy(),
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
export class Comment extends Audited {
  @Field(() => ID)
  declare id: Opt<string>;

  @Field(() => String)
  @Property({ type: t.text })
  body!: string;

  @Field(() => GraphQLJSONObject)
  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  metadata: Opt<Record<string, unknown>> = {};

  @ManyToOne(() => Workspace, { ref: true, deleteRule: 'cascade' })
  workspace!: Ref<Workspace>;

  @ManyToOne(() => Issue, { ref: true, deleteRule: 'cascade' })
  issue!: Ref<Issue>;

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;
}
