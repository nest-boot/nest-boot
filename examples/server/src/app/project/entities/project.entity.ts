import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import {
  Workspace,
  WorkspaceMember,
  workspaceScopePolicy,
} from '@nest-boot/auth';
import { Field, ID, ObjectType } from '@nest-boot/graphql';
import { GraphQLJSONObject } from 'graphql-type-json';

import { SoftDeletable } from '@/app/common/entities/soft-deletable.entity.js';

@ObjectType()
@Entity({ policies: [workspaceScopePolicy()] })
@Unique({ properties: ['workspace', 'id'] })
export class Project extends SoftDeletable {
  @ManyToOne(() => Workspace, {
    ref: true,
    fieldName: 'workspace_id',
    deleteRule: 'cascade',
  })
  workspace!: Ref<Workspace>;

  @Field(() => ID)
  declare id: Opt<string>;

  @Field(() => String)
  @Property({ type: t.text })
  name!: string;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: Opt<string> | null = null;

  @Field(() => GraphQLJSONObject)
  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  metadata: Opt<Record<string, unknown>> = {};

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, nullable: true })
  archivedAt: Opt<Date> | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  archivedBy: Opt<Ref<WorkspaceMember>> | null = null;
}
