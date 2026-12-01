import { type Ref } from '@mikro-orm/core';
import { Entity, ManyToOne } from '@mikro-orm/decorators/legacy';
import { WorkspaceMember } from '@nest-boot/auth';
import { mixinSoftDelete } from '@nest-boot/database';
import { Field, ObjectType } from '@nest-boot/graphql';

import { Audited } from './audited.entity.js';

@ObjectType({ isAbstract: true })
@Entity({ abstract: true })
export abstract class SoftDeletable extends mixinSoftDelete(Audited, {
  policies: false,
  decorators: [Field(() => Date, { nullable: true })],
}) {
  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  deletedBy: Ref<WorkspaceMember> | null = null;
}
