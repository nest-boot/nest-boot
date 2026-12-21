import type { Ref } from '@mikro-orm/core';
import { Entity, Unique } from '@mikro-orm/decorators/legacy';
import { WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { mixinWorkspaceFile } from '@nest-boot/file';

import { Project } from './project.entity.js';

@Entity({ tableName: 'project_description_files' })
@Unique({ properties: ['project', 'workspace', 'file'] })
export class ProjectDescriptionFile extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Project, { deleteRule: 'cascade' })
  project!: Ref<Project>;
}
