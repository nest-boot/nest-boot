import { t } from '@mikro-orm/core';
import { Entity, Property, Unique } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

@Entity()
@Unique({ properties: ['workspace'] })
export class IssueSequence extends mixinWorkspace(BaseEntity) {
  @Property({ type: t.integer })
  lastNumber!: number;
}
