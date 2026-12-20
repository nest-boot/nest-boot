import { t } from "@mikro-orm/core";
import { Entity, Index, Property } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

/** Built-in Verification entity with authentication persistence and access policies. */
@Entity({
  policies: [
    {
      command: "all",
      roles: ["anonymous", "authenticated"],
      using: () => "false",
      check: () => "false",
    },
  ],
})
export class Verification extends BaseEntity {
  /** Identifier associated with this verification (e.g. email address). */
  @Index()
  @Property({ type: t.text })
  identifier!: string;

  /** Verification token value. */
  @Property({ type: t.text })
  value!: string;

  /** Timestamp when this verification expires. */
  @Property({ type: t.datetime, length: 3 })
  expiresAt!: Date;
}
