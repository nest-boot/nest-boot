import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueDescriptionFile } from '@/app/issue/entities/issue-description-file.entity.js';

@Repository(IssueDescriptionFile)
export class IssueDescriptionFileRepository extends EntityRepository<IssueDescriptionFile> {}
