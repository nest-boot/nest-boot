import { t } from '@mikro-orm/core';
import { Entity, Property, Unique } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { Field, ObjectType } from '@nest-boot/graphql';

import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';

@ObjectType({
  description:
    'A workspace label used to categorize and filter issues, such as Bug or Feature.',
})
@Entity({ tableName: 'label' })
@Unique({ properties: ['workspace', 'name'] })
export class IssueLabel extends mixinWorkspace(mixinAudit(BaseEntity)) {
  @Field(() => String, {
    description: 'The label’s display name, unique within the workspace.',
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
