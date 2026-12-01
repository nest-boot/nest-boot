import { t } from '@mikro-orm/core';
import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

@Entity()
export class IssueSequence extends mixinWorkspace(BaseEntity, {
  property: { unique: true, index: false },
}) {
  @Property({ type: t.integer })
  lastNumber!: number;
}
