import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  Index,
  ManyToOne,
  PrimaryKey,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';
import { Field, HideField, ID, Int, ObjectType } from '@nest-boot/graphql';
import { GraphQLJSONObject } from 'graphql-type-json';

import { Audited } from '@/app/common/entities/audited.entity.js';

@ObjectType()
@Entity({
  policies: [workspaceScopePolicy()],
  triggers: [
    {
      name: 'enqueue_file_deletion',
      timing: 'after',
      events: ['delete'],
      body: `insert into public.file_deletion (storage_key, workspace_id)
      values (old.storage_key, old.workspace_id);
      return old;`,
    },
  ],
})
@Index({ properties: ['workspace', 'createdAt'] })
@Unique({ properties: ['storageKey'] })
export class File extends Audited {
  @Field(() => ID)
  @PrimaryKey({ type: t.uuid, autoincrement: false })
  id!: string;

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
  alt: Opt<string> | null = null;

  @Field(() => GraphQLJSONObject)
  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  metadata: Opt<Record<string, unknown>> = {};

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

  @ManyToOne(() => Workspace, { ref: true, deleteRule: 'cascade' })
  workspace!: Ref<Workspace>;

  @Field(() => Date)
  @Property({ type: t.datetime })
  createdAt: Opt<Date> = new Date();

  @Field(() => Date)
  @Property({ type: t.datetime, onUpdate: () => new Date() })
  updatedAt: Opt<Date> = new Date();
}
