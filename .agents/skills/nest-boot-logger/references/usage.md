# Structured Logging, `assign()` & Error Serialization

## Using `Logger` in Domain Services

Inject `Logger` from `@nest-boot/logger` alongside your `EntityRepository` and `EntityManager`:

```ts
import { EntityManager } from "@mikro-orm/core";
import { authorize, PreAuthorize, type Workspace } from "@nest-boot/auth";
import { Logger } from "@nest-boot/logger";
import { Injectable } from "@nestjs/common";

import type { CreateProjectInput } from "../dtos/create-project.input.js";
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
    input: CreateProjectInput,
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
  - `verbose` / `debug`: High-volume diagnostic state disabled in production by default.
  - `log` (Pino `info`): Meaningful business milestones or state transitions.
  - `warn`: Recoverable anomalies, retries, rate-limit throttling, or degraded fallbacks.
  - `error`: Unexpected failures requiring operator attention (avoid double-logging expected 4xx validation/not-found client errors that Nest filters handle cleanly).
