import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-entity-property-datetime-precision.js";

const entity = (
  options: string,
  decorator = "Property",
) => `import { t as types, DateTimeType as Stamp } from "@mikro-orm/core";
import { Entity, ${decorator} as Column } from "@mikro-orm/decorators/legacy";
@Entity() class Item {
  @Column({ ${options} })
  updatedAt!: Date;
}`;

new RuleTester().run("database-entity-property-datetime-precision", rule, {
  valid: [
    ...[0, 1, 2, 3].map((length) =>
      entity(`type: types.datetime, length: ${length}`),
    ),
    `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity() class Item {
  @readonlyField @Property() createdAt!: Date;
  @Property({ nullable: true }) expiresAt!: Date | null;
  @Property(options) updatedAt!: Date;
  get active() { return this.expiresAt === null; }
}`,
    entity("type: types.date"),
    entity("type: types.time"),
    entity("type: types.datetime, length: precision"),
    entity("type: types.datetime, ...options"),
    entity("type: types.datetime, [option]: 6"),
    entity('type: types.datetime, columnType: "timestamptz(6)"'),
    entity('type: types.datetime, columnTypes: ["timestamptz(6)"]'),
    entity("type: types.datetime").replace("@Entity()", ""),
    entity("type: types.datetime").replace("@mikro-orm/core", "other"),
    entity("type: types.datetime").replace("@Column", "@Other"),
  ],
  invalid: [
    {
      code: entity("type: types.datetime,", "PrimaryKey"),
      output: entity("type: types.datetime, length: 3,", "PrimaryKey"),
      errors: [{ messageId: "missingPrecision" }],
    },
    ...["types.datetime", "Stamp", "new Stamp()"].map((type) => ({
      code: entity(`type: ${type}, nullable: true`),
      output: entity(`type: ${type}, length: 3, nullable: true`),
      errors: [{ messageId: "missingPrecision" as const }],
    })),
    {
      code: entity("type: types.datetime, length: 4"),
      output: null,
      errors: [{ messageId: "excessPrecision" }],
    },
    {
      code: "const length = 6;\n" + entity("type: types.datetime, length"),
      output: null,
      errors: [{ messageId: "excessPrecision" }],
    },
    {
      code: `import { t } from "@mikro-orm/core";
import { Embeddable, Property } from "@mikro-orm/decorators/legacy";
@Embeddable() class AuditStamp {
  @Property({ type: t.datetime })
  verifiedAt!: Date;
}`,
      output: `import { t } from "@mikro-orm/core";
import { Embeddable, Property } from "@mikro-orm/decorators/legacy";
@Embeddable() class AuditStamp {
  @Property({ type: t.datetime, length: 3 })
  verifiedAt!: Date;
}`,
      errors: [{ messageId: "missingPrecision" }],
    },
  ],
});
