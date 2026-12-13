import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./dependency-injection-parameter-name.js";

const tester = new RuleTester({
  languageOptions: {
    parserOptions: {
      projectService: {
        allowDefaultProject: ["*.ts*"],
        defaultProject: "tsconfig.json",
      },
      tsconfigRootDir: path.resolve(import.meta.dirname, "../.."),
    },
  },
});

tester.run("dependency-injection-parameter-name", rule, {
  valid: [
    {
      code: `
      import { Inject, Injectable } from "@nestjs/common";
      import { EntityManager } from "@mikro-orm/core";
      import { MikroORM, MikroORM as DriverORM, SqlEntityManager } from "@mikro-orm/postgresql";
      class I18nMiddleware {}
      @Injectable()
      class Worker {
        constructor(@Inject(EntityManager) em: SqlEntityManager, orm: MikroORM, driverORM: DriverORM, i18nMiddleware: I18nMiddleware) {}
      }
      `,
      options: [{ aliases: { EntityManager: "em", MikroORM: "orm" } }],
    },
    `
      import { Injectable } from "@nestjs/common";
      class IssueService {}
      class EntityManager {}
      class MikroORM {}
      class ConnectionManager {}
      @Injectable()
      class Worker {
        constructor(issueService: IssueService, private readonly entityManager: EntityManager, mikroORM: MikroORM, connectionManager: ConnectionManager) {}
      }
    `,
    {
      code: `
        import { Controller } from "@nestjs/common";
        class EntityManager {}
        class ConnectionManager {}
        class ConfigService {}
        @Controller()
        class Worker {
          constructor(manager: EntityManager, cm: ConnectionManager, config: ConfigService) {}
        }
      `,
      options: [
        {
          aliases: {
            EntityManager: "manager",
            ConnectionManager: "cm",
            ConfigService: "config",
          },
        },
      ],
    },
    `
      import { Injectable } from "@nestjs/common";
      class IssueService {}
      class PlainClass { constructor(service: IssueService) {} }
      interface Options {}
      @Injectable()
      class Worker {
        constructor(settings: Options, retries: number) {}
        run(service: IssueService) {}
      }
    `,
    `
      import { Inject, Injectable } from "@nestjs/common";
      const SECONDARY = Symbol();
      class Client {}
      @Injectable()
      class Worker {
        constructor(@Inject("PRIMARY") primary: Client, @Inject(SECONDARY) secondary: Client) {}
      }
    `,
    `
      import { Injectable } from "@nestjs/common";
      import { InjectEntityManager } from "@mikro-orm/nestjs";
      import { InjectMikroORM } from "@nest-boot/database";
      class IssueRepository {}
      class ProjectRepository {}
      class MikroORM {}
      class EntityManager {}
      @Injectable()
      class Worker {
        constructor(
          issueRepository: IssueRepository,
          projectRepository: ProjectRepository,
          @InjectEntityManager("reporting") reportingEm: EntityManager,
          @InjectMikroORM("audit") auditOrm: MikroORM
        ) {}
      }
    `,
  ],
  invalid: [
    {
      code: `
        import { Job as QueueJob, Queue } from "@nest-boot/queue";
        class ConfigService {}
        @Queue()
        class ReportQueue { constructor(config: ConfigService) {} }
        @QueueJob(ReportQueue)
        class ReportJob { constructor(config: ConfigService) {} }
      `,
      errors: [
        {
          messageId: "parameterName",
          data: { className: "ConfigService", expectedName: "configService" },
        },
        {
          messageId: "parameterName",
          data: { className: "ConfigService", expectedName: "configService" },
        },
      ],
    },
    {
      code: `
        import { Injectable as Provider } from "@nestjs/common";
        import { EntityManager as DatabaseManager } from "@mikro-orm/core";
        class IssueService {}
        @Provider()
        class Worker {
          constructor(private readonly service: IssueService, em: DatabaseManager) {}
        }
      `,
      errors: [
        {
          messageId: "parameterName",
          data: { className: "IssueService", expectedName: "issueService" },
        },
        {
          messageId: "parameterName",
          data: {
            className: "DatabaseManager",
            expectedName: "databaseManager",
          },
        },
      ],
    },
    {
      code: `
        import { Inject, Injectable } from "@nestjs/common";
        import { MikroORM as DriverORM } from "@mikro-orm/postgresql";
        @Injectable()
        class Worker {
          constructor(@Inject(DriverORM) orm: DriverORM) {}
        }
      `,
      options: [{ aliases: { MikroORM: "orm" } }],
      errors: [
        {
          messageId: "parameterName",
          data: { className: "DriverORM", expectedName: "driverORM" },
        },
      ],
    },
    {
      code: `
        import * as nest from "@nestjs/common";
        class IssueService {}
        class Worker {
          constructor(@nest.Inject(IssueService) private readonly issue: IssueService) {}
        }
      `,
      errors: [
        {
          messageId: "parameterName",
          data: { className: "IssueService", expectedName: "issueService" },
        },
      ],
    },
  ],
});
