import { EntityRepository, Repository } from '@nest-boot/database';

import { Issue } from '../entities/issue.entity.js';

@Repository(Issue)
export class IssueRepository extends EntityRepository<Issue> {}
