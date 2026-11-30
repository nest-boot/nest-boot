import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';
import {
  customFieldReferenceTrigger,
  HasCustomFields,
  mixinCustomFields,
} from '@nest-boot/custom-field';
import { Field, HideField, ID, Int, ObjectType } from '@nest-boot/graphql';

import { Audited } from '@/app/common/entities/audited.entity.js';

@ObjectType({ implements: () => [HasCustomFields] })
@Entity({
  policies: [workspaceScopePolicy()],
  triggers: [
    customFieldReferenceTrigger(() => File),
    {
      name: 'enqueue_file_deletion',
      timing: 'after',
      events: ['delete'],
      body: `insert into public.file_deletion (id, storage_key, workspace_id)
      values (old.id, old.storage_key, old.workspace_id);
      return old;`,
    },
  ],
})
@Index({ properties: ['workspace', 'createdAt'] })
@Unique({ properties: ['storageKey'] })
export class File extends mixinCustomFields(Audited) {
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
    formula: (columns) => `(exists (
    select 1 from public.file_reference as usage
    where usage.file_id = ${columns.id} and usage.workspace_id = ${columns.workspace}
  ) or exists (
    select 1 from public.custom_field_reference as ref
    where ref.target_entity_type = 'File' and ref.target_entity_id = ${columns.id} and ref.workspace_id = ${columns.workspace}
  ))`,
  })
  isUsed: Opt<boolean> = false;

  @HideField()
  @Property({ type: t.text, hidden: true })
  storageKey!: string;

  @ManyToOne(() => Workspace, { ref: true, deleteRule: 'cascade' })
  workspace!: Ref<Workspace>;

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;
}
