import type { Ref } from '@mikro-orm/core';
import { Entity, Unique } from '@mikro-orm/decorators/legacy';
import { WorkspaceManyToOne } from '@nest-boot/auth';
import { ObjectType } from '@nest-boot/graphql';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { Attachment } from './attachment.entity.js';

@ObjectType({
  description:
    'A workspace file attached to the issue independently of its Markdown description.',
})
@Entity({ tableName: 'issue_attachments' })
@Unique({ properties: ['issue', 'workspace', 'file'] })
export class IssueAttachment extends Attachment {
  @WorkspaceManyToOne(() => Issue, { deleteRule: 'cascade' })
  issue!: Ref<Issue>;
}
