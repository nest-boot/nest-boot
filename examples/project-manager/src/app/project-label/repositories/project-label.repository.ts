import { EntityRepository, Repository } from '@nest-boot/database';

import { ProjectLabel } from '../entities/project-label.entity.js';

@Repository(ProjectLabel)
export class ProjectLabelRepository extends EntityRepository<ProjectLabel> {}
