import { EntityRepository, Repository } from '@nest-boot/database';

import { AgentConversation } from '../entities/agent-conversation.entity.js';

@Repository(AgentConversation)
export class AgentConversationRepository extends EntityRepository<AgentConversation> {}
