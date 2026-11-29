import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  Enum,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';
import { BaseEntity, mixinPosition } from '@nest-boot/database';
import { Field, ID, ObjectType } from '@nest-boot/graphql';

import { WorkflowStateType } from '../enums/workflow-state-type.enum.js';

@ObjectType()
@Entity({ policies: [workspaceScopePolicy()] })
@Unique({ properties: ['workspace', 'id'] })
export class WorkflowState extends mixinPosition(BaseEntity) {
  @ManyToOne(() => Workspace, {
    ref: true,
    deleteRule: 'cascade',
  })
  workspace!: Ref<Workspace>;

  @Field(() => ID)
  declare id: Opt<string>;

  @Field(() => String)
  @Property({ type: t.text })
  name!: string;

  @Field(() => String)
  @Property({ type: t.text, default: '#64748b' })
  color: Opt<string> = '#64748b';

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: Opt<string> | null = null;

  @Field(() => WorkflowStateType)
  @Enum(() => WorkflowStateType)
  type!: WorkflowStateType;

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, nullable: true })
  archivedAt: Opt<Date> | null = null;
}
