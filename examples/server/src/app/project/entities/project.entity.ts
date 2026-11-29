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
import {
  customFieldReferenceTrigger,
  HasCustomFields,
  mixinCustomFields,
} from '@nest-boot/custom-field';
import { Field, ID, ObjectType } from '@nest-boot/graphql';

import { SoftDeletable } from '@/app/common/entities/soft-deletable.entity.js';

@ObjectType({ implements: () => [HasCustomFields] })
@Entity({
  policies: [workspaceScopePolicy()],
  triggers: [customFieldReferenceTrigger(() => Project)],
})
@Unique({ properties: ['workspace', 'id'] })
export class Project extends mixinCustomFields(SoftDeletable) {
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
  description: string | null = null;

  @Field(() => Date, { nullable: true })
  declare deletedAt: Date | null;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, nullable: true })
  archivedAt: Date | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  archivedBy: Ref<WorkspaceMember> | null = null;
}
