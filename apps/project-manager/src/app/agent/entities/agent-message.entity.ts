import type { MastraDBMessage } from '@mastra/core/agent';
import { type Opt, type Ref, t } from '@mikro-orm/core';
import { Entity, Index, Property } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, HideField, ObjectType } from '@nest-boot/graphql';

import type { WorkspaceAgentMessage } from '../types/workspace-agent-message.type.js';
import { toAgentMessageParts } from '../utils/to-agent-message-parts.util.js';
import { AgentConversation } from './agent-conversation.entity.js';

@ObjectType({
  description:
    'A visible message turn recorded within an AI assistant conversation.',
})
@Entity()
@Index({ properties: ['workspace', 'conversation', 'createdAt', 'id'] })
export class AgentMessage extends mixinWorkspace(BaseEntity, {
  decorators: [HideField()],
}) {
  @HideField()
  @WorkspaceManyToOne(() => AgentConversation, {
    deleteRule: 'cascade',
  })
  conversation!: Ref<AgentConversation>;

  @Field(() => String, {
    description:
      'The speaker role for this message turn, such as `user` or `assistant`.',
  })
  @Property({ type: t.text })
  role!: MastraDBMessage['role'];

  @HideField()
  @Property({ type: t.json })
  content!: MastraDBMessage['content'];

  @HideField()
  @Property({ type: t.text, nullable: true })
  type?: string;

  @HideField()
  @Property({ type: t.boolean, default: false })
  visible: Opt<boolean> = false;

  toPublicParts(): WorkspaceAgentMessage['parts'] {
    return toAgentMessageParts(this.toMessage());
  }

  toMessage(resourceId?: string): MastraDBMessage {
    return {
      id: this.id,
      threadId: this.conversation.id,
      resourceId,
      role: this.role,
      content: this.content,
      type: this.type ?? undefined,
      createdAt: this.createdAt,
    };
  }
}
