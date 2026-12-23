import { EntityRepository, Repository } from '@nest-boot/database';

import { ProjectCommentBodyFile } from '@/app/project-comment/entities/project-comment-body-file.entity.js';

@Repository(ProjectCommentBodyFile)
export class ProjectCommentBodyFileRepository extends EntityRepository<ProjectCommentBodyFile> {}
