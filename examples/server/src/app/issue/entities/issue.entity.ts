import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import {
  mixinWorkspace,
  WorkspaceManyToOne,
  WorkspaceMember,
} from '@nest-boot/auth';
import { HasCustomFields, mixinCustomFields } from '@nest-boot/custom-field';
import { BaseEntity, mixinPosition } from '@nest-boot/database';
import { Field, Int, ObjectType } from '@nest-boot/graphql';

import { mixinArchive } from '@/app/common/utils/mixin-archive.util.js';
import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { mixinTrash } from '@/app/common/utils/mixin-trash.util.js';
import { createDeleteFileReferencesTrigger } from '@/app/file/utils/create-delete-file-references-trigger.util.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';

@ObjectType({ implements: () => [HasCustomFields] })
@Entity({
  triggers: [createDeleteFileReferencesTrigger()],
})
@Unique({ properties: ['workspace', 'id'] })
@Unique({ properties: ['workspace', 'number'] })
@Unique({ properties: ['workspace', 'position'] })
export class Issue extends mixinCustomFields(
  mixinPosition(
    mixinTrash(mixinArchive(mixinWorkspace(mixinAudit(BaseEntity)))),
  ),
) {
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

  @WorkspaceManyToOne(() => Project, {
    foreignKeyName: 'issue_workspace_project_foreign',
    nullable: true,
    deleteRule: 'no action',
  })
  project: Ref<Project> | null = null;

  @WorkspaceManyToOne(() => WorkflowState, {
    foreignKeyName: 'issue_workspace_state_foreign',
  })
  state!: Ref<WorkflowState>;
}
