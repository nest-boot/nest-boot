import { EntityRepository, Repository } from '@nest-boot/database';

import { ProjectDescriptionFile } from '@/app/project/entities/project-description-file.entity.js';

@Repository(ProjectDescriptionFile)
export class ProjectDescriptionFileRepository extends EntityRepository<ProjectDescriptionFile> {}
