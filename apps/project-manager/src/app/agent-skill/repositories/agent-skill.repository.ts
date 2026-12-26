import { EntityRepository, Repository } from '@nest-boot/database';

import { AgentSkill } from '../entities/agent-skill.entity.js';

@Repository(AgentSkill)
export class AgentSkillRepository extends EntityRepository<AgentSkill> {}
