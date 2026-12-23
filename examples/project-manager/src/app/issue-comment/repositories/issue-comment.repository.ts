import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueComment } from '../entities/issue-comment.entity.js';

@Repository(IssueComment)
export class IssueCommentRepository extends EntityRepository<IssueComment> {}
