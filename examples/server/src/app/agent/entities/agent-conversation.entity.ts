import type { StorageThreadType } from '@mastra/core/memory';
import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, HideField, ID, ObjectType } from '@nest-boot/graphql';

@ObjectType()
@Entity({ policies: [workspaceScopePolicy()] })
@Index({ properties: ['workspace', 'resourceId', 'updatedAt', 'id'] })
@Unique({ properties: ['workspace', 'id'] })
export class AgentConversation extends BaseEntity {
  @Field(() => ID)
  declare id: Opt<string>;

  @HideField()
  @ManyToOne(() => Workspace, { ref: true, deleteRule: 'cascade' })
  workspace!: Ref<Workspace>;

  @HideField()
  @Property({ type: t.uuid })
  resourceId!: string;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  title?: string;

  @HideField()
  @Property({ type: t.json, nullable: true })
  metadata?: Record<string, unknown>;

  @Field(() => Date)
  declare createdAt: Opt<Date>;

  @Field(() => Date)
  declare updatedAt: Opt<Date>;

  toThread(): StorageThreadType {
    return {
      id: this.id,
      resourceId: this.resourceId,
      title: this.title ?? undefined,
      metadata: this.metadata ?? undefined,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
