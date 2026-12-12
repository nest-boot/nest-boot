import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";
import { Field, ObjectType } from "@nest-boot/graphql";

import { CustomViewDefinition } from "../dtos/custom-view-definition.input.js";
import { CustomViewResourceType } from "../enums/custom-view-resource-type.enum.js";

@ObjectType({ isAbstract: true })
@Entity({ abstract: true })
export abstract class BaseCustomView extends BaseEntity {
  @Field(() => String, { description: "View name." })
  @Property({ type: t.text })
  name!: string;

  @Field(() => CustomViewResourceType, {
    description: "Registered resource whose list accepts this definition.",
  })
  @Property({ type: t.text })
  resourceType!: string;

  @Field(() => CustomViewDefinition, { description: "Saved list arguments." })
  @Property({ type: t.json })
  definition!: CustomViewDefinition;
}
