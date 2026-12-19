# nest-boot/database-no-session-context-mutation

📝 Disallow changing the session of an existing MikroORM EntityManager.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Changing a manager's database session leaves its identity map and pending writes in place. Choose a session when creating the manager with `DatabaseModule.forRoot({ session })` or use a fresh fork before opening a transaction. Pass the fork to `repository.withManager(scoped)` or bind it in a child request context.

The rule checks direct calls to MikroORM's `setSessionContext()` and `clearSessionContext()` using TypeScript declarations. Reading `getSessionContext()` is allowed. There is no autofix because the caller must decide which operations belong to the new scope.

Keep exceptions local to framework code or tests that deliberately exercise native session transitions. Document the reason on the ESLint suppression.

## Examples

### Incorrect

```ts
import type { EntityManager } from "@mikro-orm/core";

declare const em: EntityManager;
em.setSessionContext({ role: "anonymous" });
em.clearSessionContext();
```

### Correct

```ts
import type { EntityManager } from "@mikro-orm/core";

declare const em: EntityManager;
const scoped = em.fork({ session: { role: "anonymous" } });
const session = scoped.getSessionContext();
```
