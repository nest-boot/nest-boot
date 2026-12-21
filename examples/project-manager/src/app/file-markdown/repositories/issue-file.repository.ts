import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueFile } from '@/app/issue/entities/issue-file.entity.js';

@Repository(IssueFile)
export class IssueFileRepository extends EntityRepository<IssueFile> {}
