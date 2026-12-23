import { EntityRepository, Repository } from '@nest-boot/database';

import { ProjectComment } from '../entities/project-comment.entity.js';

@Repository(ProjectComment)
export class ProjectCommentRepository extends EntityRepository<ProjectComment> {}
