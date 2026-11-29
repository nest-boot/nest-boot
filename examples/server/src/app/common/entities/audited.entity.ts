import { type Opt, type Ref } from '@mikro-orm/core';
import { Entity, ManyToOne } from '@mikro-orm/decorators/legacy';
import { WorkspaceMember } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { ObjectType } from '@nest-boot/graphql';

@ObjectType({ isAbstract: true })
@Entity({ abstract: true })
export abstract class Audited extends BaseEntity {
  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  createdBy: Opt<Ref<WorkspaceMember>> | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  updatedBy: Opt<Ref<WorkspaceMember>> | null = null;
}
