import { type Opt, t } from '@mikro-orm/core';
import { Entity, Enum, Property, Unique } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity, mixinPosition } from '@nest-boot/database';
import { Field, ID, ObjectType } from '@nest-boot/graphql';

import { WorkflowStateType } from '../enums/workflow-state-type.enum.js';

@ObjectType()
@Entity()
@Unique({ properties: ['workspace', 'id'] })
export class WorkflowState extends mixinPosition(mixinWorkspace(BaseEntity)) {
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
  description: string | null = null;

  @Field(() => WorkflowStateType)
  @Enum(() => WorkflowStateType)
  type!: WorkflowStateType;

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, nullable: true })
  archivedAt: Date | null = null;
}
