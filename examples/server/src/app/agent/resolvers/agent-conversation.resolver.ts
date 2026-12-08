import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';
import { ParseUUIDPipe } from '@nestjs/common';

import { AgentConversationConnection } from '../dtos/agent-conversation.connection.js';
import { AgentConversationConnectionArgs } from '../dtos/agent-conversation-connection.args.js';
import { AgentMessageConnection } from '../dtos/agent-message.connection.js';
import { AgentMessageConnectionArgs } from '../dtos/agent-message-connection.args.js';
import { AgentConversation } from '../entities/agent-conversation.entity.js';
import { AgentConversationService } from '../services/agent-conversation.service.js';

@Resolver(() => AgentConversation)
export class AgentConversationResolver {
  constructor(
    private readonly agentConversationService: AgentConversationService,
  ) {}

  @Query(() => AgentConversationConnection, {
    description:
      'Lists the current caller’s AI assistant conversations in the active workspace, ordered by `updatedAt` descending by default.',
  })
  async agentConversations(@Args() args: AgentConversationConnectionArgs) {
    return await this.agentConversationService.list(args);
  }

  @Query(() => AgentConversation, {
    nullable: true,
    description:
      'Finds one of the current caller’s AI assistant conversations by UUID, or returns null if not found.',
  })
  async agentConversation(
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the AI assistant conversation to fetch.',
      },
      new ParseUUIDPipe(),
    )
    id: string,
  ) {
    return await this.agentConversationService.get(id);
  }

  @Mutation(() => AgentConversation, {
    description:
      'Starts a new empty AI assistant conversation for the current caller in the active workspace.',
  })
  async createAgentConversation() {
    return await this.agentConversationService.create();
  }

  @ResolveField(() => AgentMessageConnection, {
    description:
      'Visible message turns in this conversation, ordered chronologically by `createdAt` ascending by default.',
  })
  async messages(
    @Parent() conversation: AgentConversation,
    @Args() args: AgentMessageConnectionArgs,
  ) {
    return await this.agentConversationService.messages(conversation.id, args);
  }
}
