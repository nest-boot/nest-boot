import type { MastraDBMessage } from '@mastra/core/agent';
import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  Index,
  ManyToOne,
  Property,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, type Workspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, HideField, ID, ObjectType } from '@nest-boot/graphql';

import type { WorkspaceAgentMessage } from '../types/workspace-agent-message.type.js';
import { toAgentMessageParts } from '../utils/to-agent-message-parts.util.js';
import { AgentConversation } from './agent-conversation.entity.js';

@ObjectType()
@Entity()
@Index({ properties: ['workspace', 'conversation', 'createdAt', 'id'] })
export class AgentMessage extends mixinWorkspace(BaseEntity, {
  decorators: [HideField()],
}) {
  @Field(() => ID)
  declare id: Opt<string>;

  // Shared composite FK joinColumns omit the DB default on workspace_id.
  @HideField()
  declare workspace: Ref<Workspace>;

  @HideField()
  @ManyToOne(() => AgentConversation, {
    ref: true,
    joinColumns: ['workspace_id', 'conversation_id'],
    columnTypes: ['uuid', 'uuid'],
    referencedColumnNames: ['workspace_id', 'id'],
    ownColumns: ['conversation_id'],
    deleteRule: 'cascade',
    updateRule: 'no action',
  })
  conversation!: Ref<AgentConversation>;

  @Field(() => String)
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

  @Field(() => Date)
  declare createdAt: Opt<Date>;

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
