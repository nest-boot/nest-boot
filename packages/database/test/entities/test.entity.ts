import { Entity } from "@mikro-orm/decorators/legacy";

import { BaseEntity } from "../../src/entities/base.entity.js";

@Entity()
export class TestEntity extends BaseEntity {}
