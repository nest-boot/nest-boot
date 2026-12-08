import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueRelation } from '../entities/issue-relation.entity.js';

@Repository(IssueRelation)
export class IssueRelationRepository extends EntityRepository<IssueRelation> {}
