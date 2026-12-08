import { type Opt, t } from '@mikro-orm/core';
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity, mixinPosition } from '@nest-boot/database';
import { Field, ObjectType } from '@nest-boot/graphql';

import { WorkflowStateType } from '../enums/workflow-state-type.enum.js';

@ObjectType({
  description:
    'An issue status in a workspace’s workflow, such as Backlog, Todo, In progress, or Done. Names and colors are customizable, while `type` determines lifecycle behavior and timestamps.',
})
@Entity()
export class WorkflowState extends mixinPosition(mixinWorkspace(BaseEntity)) {
  @Field(() => String, {
    description:
      'The human-readable name of the workflow state, case-insensitively unique within the workspace.',
  })
  @Property({ type: t.text })
  name!: string;

  @Field(() => String, {
    description:
      'The display color of the workflow state as a 6-digit hexadecimal CSS color, such as `#5E6AD2`.',
  })
  @Property({ type: t.text, default: '#64748b' })
  color: Opt<string> = '#64748b';

  @Field(() => String, {
    nullable: true,
    description:
      'Optional description explaining when issues belong in this workflow state. Null if none is set.',
  })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @Field(() => WorkflowStateType, {
    description:
      'The immutable workflow category of this state (`TRIAGE`, `BACKLOG`, `UNSTARTED`, `STARTED`, `COMPLETED`, `CANCELED`, or `DUPLICATE`).',
  })
  @Enum(() => WorkflowStateType)
  type!: WorkflowStateType;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the workflow state was archived, in UTC. Null while the workflow state is active.',
  })
  @Property({ type: t.datetime, nullable: true })
  archivedAt: Date | null = null;
}
