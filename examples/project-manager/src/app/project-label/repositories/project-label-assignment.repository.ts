import { EntityRepository, Repository } from '@nest-boot/database';

import { ProjectLabelAssignment } from '../entities/project-label-assignment.entity.js';

@Repository(ProjectLabelAssignment)
export class ProjectLabelAssignmentRepository extends EntityRepository<ProjectLabelAssignment> {}
