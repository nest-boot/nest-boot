import { type Ref, t } from '@mikro-orm/core';
import { Entity, ManyToOne, Property } from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';

@Entity({ policies: [workspaceScopePolicy()] })
export class IssueSequence {
  @ManyToOne(() => Workspace, {
    ref: true,
    primary: true,
    deleteRule: 'cascade',
  })
  workspace!: Ref<Workspace>;

  @Property({ type: t.integer })
  lastNumber!: number;
}
