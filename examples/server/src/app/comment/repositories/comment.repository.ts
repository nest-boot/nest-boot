import { EntityRepository, Repository } from '@nest-boot/database';

import { Comment } from '../entities/comment.entity.js';

@Repository(Comment)
export class CommentRepository extends EntityRepository<Comment> {}
