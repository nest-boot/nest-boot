import type { Ref } from '@mikro-orm/core';
import { Entity, Unique } from '@mikro-orm/decorators/legacy';
import { WorkspaceManyToOne } from '@nest-boot/auth';
import { ObjectType } from '@nest-boot/graphql';

import { Project } from '@/app/project/entities/project.entity.js';

import { Attachment } from './attachment.entity.js';

@ObjectType({
  description:
    'A workspace file attached to the project independently of its Markdown description.',
})
@Entity({ tableName: 'project_attachments' })
@Unique({ properties: ['project', 'workspace', 'file'] })
export class ProjectAttachment extends Attachment {
  @WorkspaceManyToOne(() => Project, { deleteRule: 'cascade' })
  project!: Ref<Project>;
}
