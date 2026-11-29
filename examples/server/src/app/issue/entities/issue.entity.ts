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
import { mixinPosition } from '@nest-boot/database';
import { Field, ID, Int, ObjectType } from '@nest-boot/graphql';

import { SoftDeletable } from '@/app/common/entities/soft-deletable.entity.js';
import { createDeleteFileReferencesTrigger } from '@/app/file/utils/create-delete-file-references-trigger.util.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';

@ObjectType({ implements: () => [HasCustomFields] })
@Entity({
  policies: [workspaceScopePolicy()],
  triggers: [
    createDeleteFileReferencesTrigger(),
    customFieldReferenceTrigger(() => Issue),
  ],
})
@Unique({ properties: ['workspace', 'number'] })
@Unique({ properties: ['workspace', 'position'] })
export class Issue extends mixinCustomFields(mixinPosition(SoftDeletable)) {
  @Field(() => ID)
  declare id: Opt<string>;

  @Field(() => Int)
  @Property({ type: t.integer })
  number!: number;

  @Field(() => String)
  @Property({ type: t.string, length: 240 })
  title!: string;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @Field(() => Int)
  @Property({ type: t.integer, default: 0 })
  priority: Opt<number> = 0;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, length: 3, nullable: true })
  dueAt: Date | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  assignee: Ref<WorkspaceMember> | null = null;

  @ManyToOne(() => Workspace, { ref: true, deleteRule: 'cascade' })
  workspace!: Ref<Workspace>;

  // Place the target primary key first for MikroORM scalar relation updates.
  @ManyToOne(() => Project, {
    ref: true,
    joinColumns: ['project_id', 'workspace_id'],
    columnTypes: ['uuid', 'uuid'],
    referencedColumnNames: ['id', 'workspace_id'],
    ownColumns: ['project_id'],
    foreignKeyName: 'issue_workspace_project_foreign',
    nullable: true,
    deleteRule: 'no action',
    updateRule: 'no action',
  })
  project: Ref<Project> | null = null;

  @ManyToOne(() => WorkflowState, {
    ref: true,
    // Reuse Issue.workspace_id so the foreign key enforces workspace ownership.
    joinColumns: ['state_id', 'workspace_id'],
    columnTypes: ['uuid', 'uuid'],
    referencedColumnNames: ['id', 'workspace_id'],
    ownColumns: ['state_id'],
    foreignKeyName: 'issue_workspace_state_foreign',
    updateRule: 'no action',
  })
  state!: Ref<WorkflowState>;

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;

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
