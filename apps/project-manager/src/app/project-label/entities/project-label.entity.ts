import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Check,
  Entity,
  Enum,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import {
  mixinWorkspace,
  WorkspaceManyToOne,
  WorkspaceMember,
} from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, ObjectType } from '@nest-boot/graphql';

import { LabelGroupType } from '@/app/common/enums/label-group-type.enum.js';
import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';

@ObjectType({
  description:
    'A workspace label used to categorize and filter projects, such as Platform or Launch.',
})
@Entity()
@Unique({ properties: ['workspace', 'name'] })
@Check({
  name: 'project_label_group_shape',
  expression:
    '(is_group and parent_id is null and group_type is not null) or (not is_group and group_type is null)',
})
export class ProjectLabel extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @Field(() => Boolean, {
    description: 'Groups organize labels and cannot be assigned directly.',
  })
  @Property({ type: t.boolean, default: false })
  isGroup: Opt<boolean> = false;

  @Field(() => Date, {
    nullable: true,
    description:
      'When this label was retired. Historical assignments are retained.',
  })
  @Property({ type: t.datetime, length: 3, nullable: true })
  retiredAt: Date | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  retiredBy: Ref<WorkspaceMember> | null = null;

  @Field(() => LabelGroupType, {
    nullable: true,
    description: 'Selection mode for groups. Null for ordinary labels.',
  })
  @Enum({ items: () => LabelGroupType, nullable: true })
  groupType: LabelGroupType | null = null;

  @WorkspaceManyToOne(() => ProjectLabel, {
    foreignKeyName: 'project_label_workspace_parent_foreign',
    nullable: true,
    deleteRule: 'no action',
  })
  parent: Ref<ProjectLabel> | null = null;

  @Field(() => String, {
    description: 'The label’s display name, unique within this workspace.',
  })
  @Property({ type: t.text })
  name!: string;

  @Field(() => String, {
    description:
      'The label’s color as a 6-digit hexadecimal CSS color, such as `#EB5757`.',
  })
  @Property({ type: t.text })
  color!: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Optional description explaining when to apply the label. Null if none is set.',
  })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;
}
