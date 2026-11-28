import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  ManyToOne,
  PrimaryKey,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import {
  Workspace,
  WorkspaceMember,
  workspaceScopePolicy,
} from '@nest-boot/auth';
import { mixinPosition } from '@nest-boot/database';
import { Field, ID, Int, ObjectType } from '@nest-boot/graphql';
import { GraphQLJSONObject } from 'graphql-type-json';
import { Sonyflake } from 'sonyflake-js';

import { SoftDeletable } from '@/app/common/entities/soft-deletable.entity.js';
import { createDeleteFileReferencesTrigger } from '@/app/file/utils/create-delete-file-references-trigger.util.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';

@ObjectType()
@Entity({
  policies: [workspaceScopePolicy()],
  triggers: [createDeleteFileReferencesTrigger()],
})
@Unique({ properties: ['workspace', 'number'] })
@Unique({ properties: ['workspace', 'position'] })
export class Issue extends mixinPosition(SoftDeletable) {
  @Field(() => ID)
  @PrimaryKey({ type: t.bigint, autoincrement: false })
  id: Opt<string> = Sonyflake.next().toString();

  @Field(() => Int)
  @Property({ type: t.integer })
  number!: number;

  @Field(() => String)
  @Property({ type: t.string, length: 240 })
  title!: string;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: Opt<string> | null = null;

  @Field(() => Int)
  @Property({ type: t.integer, default: 0 })
  priority: Opt<number> = 0;

  @Field(() => String, { nullable: true })
  @Property({ type: t.date, nullable: true })
  dueDate: Opt<string> | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  assignee: Opt<Ref<WorkspaceMember>> | null = null;

  @Field(() => GraphQLJSONObject)
  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  metadata: Opt<Record<string, unknown>> = {};

  @ManyToOne(() => Workspace, { ref: true, deleteRule: 'cascade' })
  workspace!: Ref<Workspace>;

  @ManyToOne(() => Project, {
    ref: true,
    joinColumns: ['workspace_id', 'project_id'],
    referencedColumnNames: ['workspace_id', 'id'],
    ownColumns: ['project_id'],
    foreignKeyName: 'issue_workspace_project_foreign',
    nullable: true,
    deleteRule: 'no action',
    updateRule: 'no action',
  })
  project: Opt<Ref<Project>> | null = null;

  @ManyToOne(() => WorkflowState, {
    ref: true,
    // Reuse Issue.workspace_id so the foreign key enforces workspace ownership.
    joinColumns: ['workspace_id', 'state_id'],
    referencedColumnNames: ['workspace_id', 'id'],
    ownColumns: ['state_id'],
    foreignKeyName: 'issue_workspace_state_foreign',
    updateRule: 'no action',
  })
  state!: Ref<WorkflowState>;

  @Field(() => Date)
  @Property({ type: t.datetime })
  createdAt: Opt<Date> = new Date();

  @Field(() => Date)
  @Property({ type: t.datetime, onUpdate: () => new Date() })
  updatedAt: Opt<Date> = new Date();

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
