import type { Opt } from '@mikro-orm/core';
import { Entity } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '@nest-boot/database';
import { mixinWorkspaceFile } from '@nest-boot/file';
import { Field, ID, ObjectType } from '@nest-boot/graphql';

@ObjectType({ isAbstract: true })
@Entity({ abstract: true })
export abstract class Attachment extends mixinWorkspaceFile(BaseEntity) {
  @Field(() => ID, { description: 'The unique identifier of the attachment.' })
  declare id: Opt<string>;

  @Field(() => Date, { description: 'When the file was attached, in UTC.' })
  declare createdAt: Opt<Date>;

  @Field(() => Date, {
    description: 'When the attachment was last updated, in UTC.',
  })
  declare updatedAt: Opt<Date>;
}
