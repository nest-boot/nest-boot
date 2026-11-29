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

  @Query(() => AgentConversationConnection)
  async agentConversations(@Args() args: AgentConversationConnectionArgs) {
    return await this.agentConversationService.list(args);
  }

  @Query(() => AgentConversation, { nullable: true })
  async agentConversation(
    @Args('id', { type: () => ID }, new ParseUUIDPipe()) id: string,
  ) {
    return await this.agentConversationService.get(id);
  }

  @Mutation(() => AgentConversation)
  async createAgentConversation() {
    return await this.agentConversationService.create();
  }

  @ResolveField(() => AgentMessageConnection)
  async messages(
    @Parent() conversation: AgentConversation,
    @Args() args: AgentMessageConnectionArgs,
  ) {
    return await this.agentConversationService.messages(conversation.id, args);
  }
}
