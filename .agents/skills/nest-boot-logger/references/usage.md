# Structured Logging, `assign()` & Error Serialization

## Using `Logger` in Domain Services

Inject `Logger` from `@nest-boot/logger` alongside your `EntityRepository` and `EntityManager`:

```ts
import { EntityManager } from "@mikro-orm/core";
import { authorize, PreAuthorize, type Workspace } from "@nest-boot/auth";
import { Logger } from "@nest-boot/logger";
import { Injectable } from "@nestjs/common";

import type { ProjectCreateInput } from "../dtos/project-create.input.js";
import { Project } from "../entities/project.entity.js";
import { ProjectRepository } from "../repositories/project.repository.js";

@Injectable()
export class ProjectService {
  constructor(
    private readonly em: EntityManager,
    private readonly projectRepository: ProjectRepository,
    private readonly logger: Logger,
  ) {}

  @PreAuthorize("create", Project)
  async createProject(
    workspace: Workspace,
    input: ProjectCreateInput,
  ): Promise<Project> {
    this.logger.assign({ workspaceId: workspace.id });

    const project = await this.em.transactional(async (em) => {
      const created = this.projectRepository.create({
        workspace: workspace.id,
        name: input.name,
      });
      em.persist(created);
      return created;
    });

    this.logger.log("Created workspace project", { projectId: project.id });
    return project;
  }
}
```

## Method Signatures & Error Handling

`Logger` implements NestJS `LoggerService` (`verbose` -> Pino `trace`, `debug` -> `debug`, `log` -> `info`, `warn` -> `warn`, `error` -> `error`), taking the **static message string first and structured bindings object second**:

- **Static message first, structured bindings object second**:
  ```ts
  this.logger.log("Invoice settled", { invoiceId, amountCents });
  this.logger.warn("Webhook delivery timed out", { webhookId, attempt });
  ```
  Keeping dynamic values in structured fields rather than string-interpolating messages preserves log aggregation grouping in Datadog, Loki, and ClickHouse.
- **Logging `Error` instances with stack traces**:
  Pass an `Error` directly as the first argument, or pass a static message string with an `Error` or `{ err, ...bindings }` object:
  ```ts
  try {
    await this.gateway.charge(invoiceId);
  } catch (error) {
    this.logger.error("Payment gateway charge failed", {
      err: error,
      invoiceId,
    });
    throw error;
  }
  ```
- **Log level discipline**:
  - `verbose` / `debug`: Pino suppresses `trace` and `debug` at the default `info` threshold in every environment.
  - `log` (Pino `info`): Meaningful business milestones or state transitions.
  - `warn`: Recoverable anomalies, retries, rate-limit throttling, or degraded fallbacks.
  - `error`: Unexpected failures requiring operator attention (avoid double-logging expected 4xx validation/not-found client errors that Nest filters handle cleanly).

## Filter development logs

In `examples/project-manager`, use a shell pipeline to narrow the output without changing application logging. Pass a minimum level to the existing `pino-pretty` step in `pnpm dev`.

```bash
pnpm dev --minimumLevel warn
```

Use `--ignore` with a single comma-separated list to hide fields while keeping each message. The example's `dev` script already passes `--ignore`. Passing it twice fails in `pino-pretty` 13.2.0. For a custom list, start from Vite and pass the full list once.

```bash
pnpm exec vite | pnpm exec pino-pretty --ignore pid,hostname,req,res
```

To follow one group of classes, replace `Auth` with the relevant `context` prefix. Keep warnings and errors from all modules as well as plain Vite output. Start from `pnpm exec vite` because `pnpm dev` already runs `pino-pretty` and `jq` needs the raw JSON.

```bash
pnpm exec vite | jq -Rrc --unbuffered '
  fromjson? // .
  | select(type != "object" or .level >= 40 or ((.context // "") | startswith("Auth")))
' | pnpm exec pino-pretty
```

Use `jq` with `select` to filter whole records. If a log is missing, inspect the raw stream first. Neither `DEBUG=true` nor a downstream filter lowers Pino's default `info` threshold.

For [database logs](../../nest-boot-database/references/install-and-cli.md), filter Pino records with `select(.context == "Database" and (.msg == "Slow query" or .msg == "Slow query failed"))`. This includes slow failures at error level. The `params` field can contain sensitive values even with `DEBUG=false`. Hiding it with `--ignore` only affects the local display. When configuring Pino redaction for `params`, preserve the default credential paths.
