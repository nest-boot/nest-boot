import { type Opt, t } from '@mikro-orm/core';
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity, mixinPosition } from '@nest-boot/database';
import { Field, ObjectType } from '@nest-boot/graphql';

import { WorkflowStateType } from '../enums/workflow-state-type.enum.js';

@ObjectType()
@Entity()
export class WorkflowState extends mixinPosition(mixinWorkspace(BaseEntity)) {
  @Field(() => String)
  @Property({ type: t.text })
  name!: string;

  @Field(() => String)
  @Property({ type: t.text, default: '#64748b' })
  color: Opt<string> = '#64748b';

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @Field(() => WorkflowStateType)
  @Enum(() => WorkflowStateType)
  type!: WorkflowStateType;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, nullable: true })
  archivedAt: Date | null = null;
}
