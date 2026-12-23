import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueCommentBodyFile } from '@/app/issue-comment/entities/issue-comment-body-file.entity.js';

@Repository(IssueCommentBodyFile)
export class IssueCommentBodyFileRepository extends EntityRepository<IssueCommentBodyFile> {}
