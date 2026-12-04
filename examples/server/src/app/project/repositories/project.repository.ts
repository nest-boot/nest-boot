import { EntityRepository, Repository } from '@nest-boot/database';

import { Project } from '../entities/project.entity.js';

@Repository(Project)
export class ProjectRepository extends EntityRepository<Project> {}
