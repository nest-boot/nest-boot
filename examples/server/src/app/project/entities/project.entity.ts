import { type Opt, t } from '@mikro-orm/core';
import { Entity, Property, Unique } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { HasCustomFields, mixinCustomFields } from '@nest-boot/custom-field';
import { BaseEntity } from '@nest-boot/database';
import { Field, ID, ObjectType } from '@nest-boot/graphql';

import { mixinArchive } from '@/app/common/utils/mixin-archive.util.js';
import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { mixinTrash } from '@/app/common/utils/mixin-trash.util.js';

@ObjectType({ implements: () => [HasCustomFields] })
@Entity()
@Unique({ properties: ['workspace', 'id'] })
export class Project extends mixinCustomFields(
  mixinTrash(mixinArchive(mixinWorkspace(mixinAudit(BaseEntity)))),
) {
  @Field(() => ID)
  declare id: Opt<string>;

  @Field(() => String)
  @Property({ type: t.text })
  name!: string;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;
}
