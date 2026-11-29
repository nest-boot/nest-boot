import type { StorageResourceType } from '@mastra/core/storage';
import { type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

@Entity({ policies: [workspaceScopePolicy()] })
@Unique({ properties: ['workspace', 'ownerKey'] })
export class AgentMemory extends BaseEntity {
  @ManyToOne(() => Workspace, { ref: true, deleteRule: 'cascade' })
  workspace!: Ref<Workspace>;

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
