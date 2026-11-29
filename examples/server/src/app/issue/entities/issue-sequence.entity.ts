import { type Ref, t } from '@mikro-orm/core';
import { Entity, ManyToOne, Property } from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

@Entity({ policies: [workspaceScopePolicy()] })
export class IssueSequence extends BaseEntity {
  @ManyToOne(() => Workspace, {
    ref: true,
    unique: true,
    deleteRule: 'cascade',
  })
  workspace!: Ref<Workspace>;

  @Property({ type: t.integer })
  lastNumber!: number;
}
