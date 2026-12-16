import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueStatus } from '../entities/issue-status.entity.js';

@Repository(IssueStatus)
export class IssueStatusRepository extends EntityRepository<IssueStatus> {}
