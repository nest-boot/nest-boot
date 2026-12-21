import { EntityRepository, Repository } from '@nest-boot/database';

import { ProjectAttachment } from '../entities/project-attachment.entity.js';

@Repository(ProjectAttachment)
export class ProjectAttachmentRepository extends EntityRepository<ProjectAttachment> {}
