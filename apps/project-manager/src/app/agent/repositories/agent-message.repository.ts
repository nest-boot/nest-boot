import { EntityRepository, Repository } from '@nest-boot/database';

import { AgentMessage } from '../entities/agent-message.entity.js';

@Repository(AgentMessage)
export class AgentMessageRepository extends EntityRepository<AgentMessage> {}
