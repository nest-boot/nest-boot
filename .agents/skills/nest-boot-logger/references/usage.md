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

    this.logger.info({ projectId: project.id }, "Created workspace project");
    return project;
  }
}
```

## Method Signatures & Error Handling

- **Structured object first, static message second** (Pino idiom):
  ```ts
  this.logger.info({ invoiceId, amountCents }, "Invoice settled");
  this.logger.warn({ webhookId, attempt }, "Webhook delivery timed out");
  ```
  Keeping dynamic values in structured fields rather than string-interpolating messages preserves log aggregation grouping in Datadog, Loki, and ClickHouse.
- **Logging `Error` instances with stack traces**:
  Pass the `Error` either as the first argument or under `{ err }`:
  ```ts
  try {
    await this.gateway.charge(invoiceId);
  } catch (error) {
    this.logger.error(
      { err: error, invoiceId },
      "Payment gateway charge failed",
    );
    throw error;
  }
  ```
- **Log level discipline**:
  - `debug`: High-volume diagnostic state disabled in production by default.
  - `info`: Meaningful business milestones or state transitions.
  - `warn`: Recoverable anomalies, retries, rate-limit throttling, or degraded fallbacks.
  - `error`: Unexpected failures requiring operator attention (avoid double-logging expected 4xx validation/not-found client errors that Nest filters handle cleanly).
