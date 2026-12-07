import { t } from '@mikro-orm/core';
import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { HasCustomFields, mixinCustomFields } from '@nest-boot/custom-field';
import { BaseEntity, SearchableProperty } from '@nest-boot/database';
import { Field, HideField, ObjectType } from '@nest-boot/graphql';

import { mixinArchive } from '@/app/common/utils/mixin-archive.util.js';
import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { mixinTrash } from '@/app/common/utils/mixin-trash.util.js';

@ObjectType({ implements: () => [HasCustomFields] })
@Entity()
export class Project extends mixinCustomFields(
  mixinTrash(mixinArchive(mixinWorkspace(mixinAudit(BaseEntity)))),
) {
  @Field(() => String)
  @Property({ type: t.text })
  name!: string;

  @Field(() => String, { nullable: true })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @SearchableProperty({
    properties: ['name', 'description'],
    nullable: true,
  })
  @HideField()
  searchableText: string | null = null;
}
