# nest-boot/database-no-entity-construction

📝 Disallow constructing BaseEntity subclasses with new.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

`new` has no connection context. The ID stays unset until MikroORM runs `onCreate`. Use the repository for the current connection to obtain the ID immediately. Use `persist: false` to keep a draft out of the next flush.

The recommended preset exempts tests and fixtures under `test/`. There is no automatic fix because the caller chooses the repository and persistence scope.

## Examples

### Incorrect

```ts
import { BaseEntity } from "@nest-boot/database";

class Order extends BaseEntity {}
const order = new Order();
```

### Correct

```ts
import { BaseEntity, type EntityRepository } from "@nest-boot/database";

class Order extends BaseEntity {}
declare const orders: EntityRepository<Order>;
const order = orders.create({}, { persist: false });
```
