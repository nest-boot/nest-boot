import { t } from '@mikro-orm/core';
import { Entity, Property, Unique } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';

@ObjectType()
@Entity({ tableName: 'label' })
@Unique({ properties: ['workspace', 'id'] })
@Unique({ properties: ['workspace', 'name'] })
export class IssueLabel extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @Field(() => String)
  @Property({ type: t.text })
  name!: string;

  @Field(() => String)
  @Property({ type: t.text })
  color!: string;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;
}
