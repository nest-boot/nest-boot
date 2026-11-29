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

import { Audited } from '@/app/common/entities/audited.entity.js';

const visibleSkill = `member_id is null or (member_id = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid and exists (select 1 from public.workspace_member where workspace_member.id = agent_skill.member_id and workspace_member.workspace_id = agent_skill.workspace_id))`;

@ObjectType()
@Entity({
  policies: [
    workspaceScopePolicy(),
    {
      name: 'agent_skill_member_scope',
      type: 'restrictive',
      roles: ['authenticated'],
      using: visibleSkill,
      check: visibleSkill,
    },
  ],
})
@Unique({ properties: ['workspace', 'name'], where: 'member_id is null' })
@Unique({ properties: ['member', 'name'] })
export class AgentSkill extends Audited {
  @Field(() => ID)
  declare id: Opt<string>;

  @Field(() => String)
  @Property({ type: t.text })
  name!: string;

  @Field(() => String)
  @Property({ type: t.text })
  title!: string;

  @Field(() => String)
  @Property({ type: t.text })
  description!: string;

  @Field(() => String)
  @Property({ type: t.text })
  instructions!: string;

  @Field(() => GraphQLJSONObject)
  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  metadata: Opt<Record<string, unknown>> = {};

  @ManyToOne(() => Workspace, {
    ref: true,
    fieldName: 'workspace_id',
    deleteRule: 'cascade',
  })
  workspace!: Ref<Workspace>;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'cascade',
  })
  member: Opt<Ref<WorkspaceMember>> | null = null;

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;
}
