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
  triggers: [
    {
      name: 'guard_file_deletion',
      timing: 'before',
      events: ['update'],
      when: '((old.deleted_at IS NULL) <> (new.deleted_at IS NULL))',
      body: `if new.deleted_at is null then
        raise exception 'Cannot restore a file pending deletion' using errcode = 'check_violation';
      end if;
      if exists (select 1 from public.file_reference where file_id = old.id) then
        raise exception 'Cannot delete a referenced file' using errcode = 'foreign_key_violation';
      end if;
      return new;`,
    },
  ],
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
