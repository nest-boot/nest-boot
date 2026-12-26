import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueLabel } from '../entities/issue-label.entity.js';

@Repository(IssueLabel)
export class IssueLabelRepository extends EntityRepository<IssueLabel> {}
