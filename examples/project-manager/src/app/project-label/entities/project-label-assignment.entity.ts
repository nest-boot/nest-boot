import { type Ref } from '@mikro-orm/core';
import { Entity, Index, Unique } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

import { Project } from '@/app/project/entities/project.entity.js';

import { ProjectLabel } from './project-label.entity.js';

@Entity()
@Unique({ properties: ['project', 'workspace', 'label'] })
@Index({ properties: ['label', 'workspace'] })
export class ProjectLabelAssignment extends mixinWorkspace(BaseEntity) {
  @WorkspaceManyToOne(() => Project, {
    foreignKeyName: 'project_label_assignment_workspace_project_foreign',
    deleteRule: 'cascade',
  })
  project!: Ref<Project>;

  @WorkspaceManyToOne(() => ProjectLabel, {
    foreignKeyName: 'project_label_assignment_workspace_label_foreign',
    deleteRule: 'cascade',
  })
  label!: Ref<ProjectLabel>;
}
