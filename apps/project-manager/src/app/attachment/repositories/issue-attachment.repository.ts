import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueAttachment } from '../entities/issue-attachment.entity.js';

@Repository(IssueAttachment)
export class IssueAttachmentRepository extends EntityRepository<IssueAttachment> {}
