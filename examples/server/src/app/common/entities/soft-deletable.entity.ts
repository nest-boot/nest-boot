import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  Index,
  ManyToOne,
  Property,
} from '@mikro-orm/decorators/legacy';
import { WorkspaceMember } from '@nest-boot/auth';
import { Field, ObjectType } from '@nest-boot/graphql';

import { Audited } from './audited.entity.js';

@ObjectType({ isAbstract: true })
@Entity({ abstract: true })
export abstract class SoftDeletable extends Audited {
  @Field(() => Date, { nullable: true })
  @Index()
  @Property({ type: t.datetime, nullable: true })
  deletedAt: Opt<Date> | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  deletedBy: Opt<Ref<WorkspaceMember>> | null = null;
}
