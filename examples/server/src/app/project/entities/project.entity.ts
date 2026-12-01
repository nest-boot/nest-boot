import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Entity,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceMember } from '@nest-boot/auth';
import { HasCustomFields, mixinCustomFields } from '@nest-boot/custom-field';
import { BaseEntity, mixinSoftDelete } from '@nest-boot/database';
import { Field, ID, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';

@ObjectType({ implements: () => [HasCustomFields] })
@Entity()
@Unique({ properties: ['workspace', 'id'] })
export class Project extends mixinCustomFields(
  mixinSoftDelete(mixinWorkspace(mixinAudit(BaseEntity)), {
    policies: false,
    decorators: [Field(() => Date, { nullable: true })],
  }),
) {
  @Field(() => ID)
  declare id: Opt<string>;

  @Field(() => String)
  @Property({ type: t.text })
  name!: string;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @Field(() => Date, { nullable: true })
  declare deletedAt: Date | null;

  @Field(() => Date, { nullable: true })
  @Property({ type: t.datetime, nullable: true })
  archivedAt: Date | null = null;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: 'set null',
  })
  archivedBy: Ref<WorkspaceMember> | null = null;
}
