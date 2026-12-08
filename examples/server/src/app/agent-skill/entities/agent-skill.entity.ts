import { type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceMember } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';

const visibleSkill = `member_id is null or (member_id = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid and exists (select 1 from public.workspace_member where workspace_member.id = agent_skill.member_id and workspace_member.workspace_id = agent_skill.workspace_id))`;

@ObjectType({
  description:
    'A reusable set of Markdown instructions that teaches the workspace AI assistant domain-specific workflows. Skills can be personal to a workspace member or shared across the entire workspace.',
})
@Entity({
  policies: [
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
export class AgentSkill extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @Field(() => String, {
    description:
      'Kebab-case identifier slug for the skill (such as `triage-bugs`), unique within its personal or workspace-shared scope.',
  })
  @Property({ type: t.text })
  name!: string;

  @Field(() => String, {
    description: 'Human-readable display title of the skill.',
  })
  @Property({ type: t.text })
  title!: string;

  @Field(() => String, {
    description:
      'Concise summary describing what the skill does and when the AI assistant should activate it.',
  })
  @Property({ type: t.text })
  description!: string;

  @Field(() => String, {
    description:
      'Full Markdown instructions followed by the AI assistant when the skill is loaded.',
  })
  @Property({ type: t.text })
  instructions!: string;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'cascade',
  })
  member: Ref<WorkspaceMember> | null = null;
}
