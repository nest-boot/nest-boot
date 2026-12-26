import type { StorageResourceType } from '@mastra/core/storage';
import { t } from '@mikro-orm/core';
import { Entity, Property, Unique } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

@Entity()
@Unique({ properties: ['workspace', 'ownerKey'] })
export class AgentMemory extends mixinWorkspace(BaseEntity) {
  @Property({ type: t.text })
  ownerKey!: string;

  @Property({ type: t.text, nullable: true })
  workingMemory?: string;

  @Property({ type: t.json, nullable: true })
  metadata?: Record<string, unknown>;

  toResource(): StorageResourceType {
    return {
      id: this.id,
      workingMemory: this.workingMemory ?? undefined,
      metadata: this.metadata ?? undefined,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
