# nest-boot/logger-no-direct-nestjs-import

📝 Require importing Logger from @nest-boot/logger instead of @nestjs/common.

<!-- end auto-generated rule header -->

Requires application code to import `Logger` (and `LoggerModule`) from `@nest-boot/logger` instead of `@nestjs/common` so logs emit structured Pino JSON automatically correlated with the active `RequestContext` and `INQUIRER` class name.

This rule is enabled automatically on non-test source files in `@nest-boot/eslint/app` (`src/**/*.ts`) and left disabled in `@nest-boot/eslint/library` so framework packages remain decoupled from `@nest-boot/logger`. Other `@nestjs/common` imports (such as `Injectable`, `Module`, and `type LoggerService`) remain allowed.

## Examples

### Incorrect

```ts
import { Injectable, Logger } from "@nestjs/common";

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);
}
```

### Correct

```ts
import { Logger } from "@nest-boot/logger";
import { Injectable } from "@nestjs/common";

@Injectable()
export class OrderService {
  constructor(private readonly logger: Logger) {}
}
```
