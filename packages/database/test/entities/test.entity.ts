import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";

import { BaseEntity } from "../../src/entities/base.entity.js";

@Entity()
export class TestEntity extends BaseEntity {
  @Property({ type: t.text, unique: true, nullable: true })
  label?: string;
}
