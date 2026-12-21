import { EntityRepository, Repository } from '@nest-boot/database';

import { CommentBodyFile } from '@/app/comment/entities/comment-body-file.entity.js';

@Repository(CommentBodyFile)
export class CommentBodyFileRepository extends EntityRepository<CommentBodyFile> {}
