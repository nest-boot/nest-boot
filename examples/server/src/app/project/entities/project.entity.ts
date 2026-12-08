import { t } from '@mikro-orm/core';
import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { mixinWorkspace } from '@nest-boot/auth';
import { HasCustomFields, mixinCustomFields } from '@nest-boot/custom-field';
import { BaseEntity, SearchableProperty } from '@nest-boot/database';
import { Field, HideField, ObjectType } from '@nest-boot/graphql';

import { mixinArchive } from '@/app/common/utils/mixin-archive.util.js';
import { mixinAudit } from '@/app/common/utils/mixin-audit.util.js';
import { mixinTrash } from '@/app/common/utils/mixin-trash.util.js';

@ObjectType({
  implements: () => [HasCustomFields],
  description:
    'A group of issues in a workspace that work toward a shared outcome, supporting custom fields, archiving, and trash recovery.',
})
@Entity()
export class Project extends mixinCustomFields(
  mixinTrash(mixinArchive(mixinWorkspace(mixinAudit(BaseEntity)))),
) {
  @Field(() => String, {
    description: 'The name of the project.',
  })
  @Property({ type: t.text })
  name!: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Optional summary of the project’s scope and goals. Null if no description is set.',
  })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @SearchableProperty({
    properties: ['name', 'description'],
    nullable: true,
  })
  @HideField()
  searchableText: string | null = null;
}
