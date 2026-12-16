import { EntityRepository, Repository } from '@nest-boot/database';

import { AgentMemory } from '../entities/agent-memory.entity.js';

@Repository(AgentMemory)
export class AgentMemoryRepository extends EntityRepository<AgentMemory> {}
