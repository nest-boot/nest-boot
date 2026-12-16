import type { StorageThreadType } from '@mastra/core/memory';
import { t } from '@mikro-orm/core';
import { Entity, Index, Property } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, HideField, ObjectType } from '@nest-boot/graphql';

@ObjectType({
  description:
    'A conversation thread between the current workspace member and the workspace AI assistant.',
})
@Entity()
@Index({ properties: ['workspace', 'resourceId', 'updatedAt', 'id'] })
export class AgentConversation extends mixinWorkspace(BaseEntity, {
  decorators: [HideField()],
}) {
  @HideField()
  @Property({ type: t.uuid })
  resourceId!: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Human-readable title summarizing the conversation. Null before a title has been generated or set.',
  })
  @Property({ type: t.text, nullable: true })
  title?: string;

  @HideField()
  @Property({ type: t.json, nullable: true })
  metadata?: Record<string, unknown>;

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
