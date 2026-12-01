import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  Filter,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';
import { Field, HideField, ID, Int, ObjectType } from '@nest-boot/graphql';

import { Audited } from '@/app/common/entities/audited.entity.js';

@ObjectType()
@Entity({
  policies: [
    workspaceScopePolicy(),
    {
      name: 'file_delete_pending_only',
      command: 'delete',
      type: 'restrictive',
      roles: ['authenticated'],
      using: 'deleted_at is not null',
    },
  ],
})
@Filter({
  name: 'activeFile',
  cond: { workspace: { $ne: null }, deletedAt: null },
  default: true,
})
@Index({
  properties: ['id'],
  where: { $or: [{ workspace: null }, { deletedAt: { $ne: null } }] },
})
@Index({ properties: ['workspace', 'createdAt'] })
@Unique({ properties: ['storageKey'] })
export class File extends Audited {
  @Field(() => ID)
  declare id: Opt<string>;

  @Field(() => String)
  @Property({ type: t.text })
  filename!: string;

  @Field(() => String)
  @Property({ type: t.text })
  mimeType!: string;

  @Field(() => Int)
  @Property({ type: t.integer })
  size!: number;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  alt: string | null = null;

  @Field(() => Boolean)
  @Property({
    type: t.boolean,
    formula: (columns) => `exists (
    select 1 from public.file_reference as usage
    where usage.file_id = ${columns.id} and usage.workspace_id = ${columns.workspace}
  )`,
  })
  isUsed: Opt<boolean> = false;

  @HideField()
  @Property({ type: t.text, hidden: true })
  storageKey!: string;

  @ManyToOne(() => Workspace, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  workspace: Ref<Workspace> | null = null;

  @HideField()
  @Property({ type: t.datetime, nullable: true })
  deletedAt: Date | null = null;

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;
}
