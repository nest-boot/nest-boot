import type { Ref } from '@mikro-orm/core';
import { Entity, Index, ManyToOne, Unique } from '@mikro-orm/decorators/legacy';
import {
  mixinWorkspace,
  WorkspaceManyToOne,
  WorkspaceMember,
} from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

import { Project } from './project.entity.js';

@Entity()
@Unique({ properties: ['project', 'workspace', 'member'] })
@Index({ properties: ['member', 'workspace'] })
export class ProjectMember extends mixinWorkspace(BaseEntity) {
  @WorkspaceManyToOne(() => Project, {
    foreignKeyName: 'project_member_workspace_project_foreign',
    deleteRule: 'cascade',
  })
  project!: Ref<Project>;

  @ManyToOne(() => WorkspaceMember, { ref: true, deleteRule: 'cascade' })
  member!: Ref<WorkspaceMember>;
}
