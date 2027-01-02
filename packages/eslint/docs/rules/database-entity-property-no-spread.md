# nest-boot/database-entity-property-no-spread

📝 Require explicit options in entity field decorators.

<!-- end auto-generated rule header -->

Requires MikroORM `@Entity()` and `@Embeddable()` field decorators (including `@Property`, `@PrimaryKey`, `@SerializedPrimaryKey`, `@Formula`, `@Enum`, `@Embedded`, `@EncryptedProperty`, `@SearchableProperty`, `@Index`, `@Unique`, and relation decorators) to list every option explicitly instead of spreading shared configuration objects (`...shared`).

## Examples

### Incorrect

```ts
import { Property } from "@mikro-orm/decorators/legacy";

const shared = { hidden: true };

class User {
  @Property({ ...shared, nullable: true })
  passwordHash!: string | null;
}
```

### Correct

```ts
import { Property } from "@mikro-orm/decorators/legacy";

class User {
  @Property({ hidden: true, nullable: true })
  passwordHash!: string | null;
}
```
