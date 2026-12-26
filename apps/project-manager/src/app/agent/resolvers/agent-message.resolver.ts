import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';
import { GraphQLJSONObject } from 'graphql-type-json';

import { AgentMessage } from '../entities/agent-message.entity.js';

@Resolver(() => AgentMessage)
export class AgentMessageResolver {
  @ResolveField(() => [GraphQLJSONObject], {
    description:
      'Structured UI message parts (such as text, reasoning, and tool invocations) rendered for this message turn.',
  })
  parts(@Parent() message: AgentMessage) {
    return message.toPublicParts();
  }
}
