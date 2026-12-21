import { EntityRepository, Repository } from '@nest-boot/database';

import { CommentFile } from '@/app/comment/entities/comment-file.entity.js';

@Repository(CommentFile)
export class CommentFileRepository extends EntityRepository<CommentFile> {}
