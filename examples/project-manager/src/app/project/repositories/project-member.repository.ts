import { EntityRepository, Repository } from '@nest-boot/database';

import { ProjectMember } from '../entities/project-member.entity.js';

@Repository(ProjectMember)
export class ProjectMemberRepository extends EntityRepository<ProjectMember> {}
