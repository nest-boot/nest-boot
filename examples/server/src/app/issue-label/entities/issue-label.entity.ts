import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';
import { Field, ID, ObjectType } from '@nest-boot/graphql';
import { GraphQLJSONObject } from 'graphql-type-json';

import { Audited } from '@/app/common/entities/audited.entity.js';

@ObjectType()
@Entity({ tableName: 'label', policies: [workspaceScopePolicy()] })
@Unique({ properties: ['workspace', 'name'] })
export class IssueLabel extends Audited {
  @Field(() => ID)
  declare id: Opt<string>;

  @Field(() => String)
  @Property({ type: t.text })
  name!: string;

  @Field(() => String)
  @Property({ type: t.text })
  color!: string;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: Opt<string> | null = null;

  @Field(() => GraphQLJSONObject)
  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  metadata: Opt<Record<string, unknown>> = {};

  @ManyToOne(() => Workspace, { ref: true, deleteRule: 'cascade' })
  workspace!: Ref<Workspace>;

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;
}
