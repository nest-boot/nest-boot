import { EntityRepository, Repository } from '@nest-boot/database';

import { Cycle } from '../entities/cycle.entity.js';

@Repository(Cycle)
export class CycleRepository extends EntityRepository<Cycle> {}
