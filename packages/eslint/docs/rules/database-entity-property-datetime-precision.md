# nest-boot/database-entity-property-datetime-precision

📝 Require millisecond or coarser precision for MikroORM datetime columns.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

JavaScript `Date` stores milliseconds. When a PostgreSQL timestamp stores finer fractions, a cursor derived from a hydrated date can select the same row again.

For `@Property` and `@PrimaryKey` on `@Entity()` and `@Embeddable()` classes with `t.datetime` or `DateTimeType`, the fix adds `length: 3` if omitted. The rule accepts 0 through 3 and reports higher precision without overwriting it. Calendar dates, times, custom SQL column types and unresolved options are left alone. The [column configuration rule](database-entity-property-config-from-types.md) can infer `t.datetime` from a TypeScript `Date` first.

For existing tables, review the generated migration before applying it. Reducing precision can round stored values and create ties. A lint fix only changes source code.

## Examples

### Incorrect

```ts
import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";

@Entity()
class Event {
  @Property({ type: t.datetime })
  startsAt!: Date;
}
```

### Correct

```ts
import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";

@Entity()
class Event {
  @Property({ type: t.datetime, length: 3 })
  startsAt!: Date;
}
```
