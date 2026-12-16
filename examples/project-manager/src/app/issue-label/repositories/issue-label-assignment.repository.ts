import { EntityRepository, Repository } from '@nest-boot/database';

import { IssueLabelAssignment } from '../entities/issue-label-assignment.entity.js';

@Repository(IssueLabelAssignment)
export class IssueLabelAssignmentRepository extends EntityRepository<IssueLabelAssignment> {}
