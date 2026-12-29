import { Collection, type Opt, t } from '@mikro-orm/core';
import {
  Entity,
  Enum,
  OneToMany,
  Property,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity, mixinPosition } from '@nest-boot/database';
import { Field, ObjectType } from '@nest-boot/graphql';

import type { Project } from '@/app/project/entities/project.entity.js';

import { ProjectStatusType } from '../enums/project-status-type.enum.js';

@ObjectType({
  description:
    'A named, workspace-scoped stage in a project’s lifecycle. Each stage belongs to a lifecycle category and has a customizable name, color, and order.',
})
@Entity()
export class ProjectStatus extends mixinPosition(mixinWorkspace(BaseEntity), {
  decorators: [
    Field(() => String, {
      description:
        'Lexicographical display position within the lifecycle category, with lower values first.',
    }),
  ],
}) {
  @Field(() => String, {
    description:
      'The human-readable name of the project status, case-insensitively unique within the workspace.',
  })
  @Property({ type: t.text })
  name!: string;

  @Field(() => String, {
    description:
      'The display color of the project status as a 6-digit hexadecimal CSS color, such as `#5E6AD2`.',
  })
  @Property({ type: t.text, default: '#64748b' })
  color: Opt<string> = '#64748b';

  @Field(() => String, {
    nullable: true,
    description:
      'Optional explanation of when to use this project status. Null if none is set.',
  })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @Field(() => ProjectStatusType, {
    description: 'The immutable lifecycle category of this status.',
  })
  @Enum(() => ProjectStatusType)
  type!: ProjectStatusType;

  @Field(() => Boolean, {
    description:
      'Whether projects may remain in this status without a planned end.',
  })
  @Property({ type: t.boolean, default: false })
  indefinite: Opt<boolean> = false;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the project status was archived, in UTC. Null while the project status is active.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  archivedAt: Date | null = null;

  @OneToMany<Project, ProjectStatus>({
    type: 'Project',
    mappedBy: 'status',
    hidden: true,
  })
  projects = new Collection<Project>(this);
}
