import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueSequence } from '../entities/issue-sequence.entity.js';

@Repository(IssueSequence)
export class IssueSequenceRepository extends EntityRepository<IssueSequence> {}
