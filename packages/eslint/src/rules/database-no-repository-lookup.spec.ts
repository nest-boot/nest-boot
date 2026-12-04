import path from "node:path";

import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { TSESLint } from "@typescript-eslint/utils";

import rule from "./database-no-repository-lookup.js";

const typedRuleTester = new RuleTester({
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

typedRuleTester.run("database-no-repository-lookup", rule, {
  valid: [
    `
      class UserRepository {}
      class UserService {
        constructor(private readonly userRepository: UserRepository) {}
      }
    `,
    `
      import { EntityManager } from "@mikro-orm/core";
      class User {}
      class UserService {
        constructor(private readonly em: EntityManager) {}
        async list() {
          return await this.em.findAll(User);
        }
      }
    `,
    `
      import { MikroORM } from "@mikro-orm/postgresql";
      function check(orm: MikroORM) {
        return orm.em.fork();
      }
    `,
    `
      const mockEm = { getRepository: () => ({}), repo: () => ({}) };
      class User {}
      mockEm.getRepository(User);
      mockEm.repo(User);
    `,
    `
      class CustomContainer {
        getRepository(name: string) {
          return name;
        }
        repo(name: string) {
          return name;
        }
      }
      const container = new CustomContainer();
      container.getRepository("user");
      container.repo("user");
    `,
    `
      import * as mikroNest from "@mikro-orm/nestjs";
      import { getEntityManagerToken } from "@nest-boot/database";
      const token = getEntityManagerToken("default");
      void mikroNest;
      void token;
    `,
    `
      import * as db from "@nest-boot/database";
      import * as nodePath from "node:path";
      const { DatabaseModule, ...rest } = db;
      const { join } = nodePath;
      type ValidNsType = db.DatabaseModule;
      void DatabaseModule;
      void rest;
      void join;
    `,
  ],
  invalid: [
    {
      code: 'import { InjectRepository } from "@mikro-orm/nestjs";',
      errors: [
        {
          messageId: "noRepositoryToken",
          data: { name: "InjectRepository" },
        },
      ],
    },
    {
      code: 'import { InjectRepository as Repo } from "@nest-boot/database";',
      errors: [
        {
          messageId: "noRepositoryToken",
          data: { name: "InjectRepository" },
        },
      ],
    },
    {
      code: 'import { getRepositoryToken } from "@mikro-orm/nestjs";',
      errors: [
        {
          messageId: "noRepositoryToken",
          data: { name: "getRepositoryToken" },
        },
      ],
    },
    {
      code: 'import type { getRepositoryToken } from "@nest-boot/database";',
      errors: [
        {
          messageId: "noRepositoryToken",
          data: { name: "getRepositoryToken" },
        },
      ],
    },
    {
      code: 'export { InjectRepository, getRepositoryToken } from "@nest-boot/database";',
      errors: [
        {
          messageId: "noRepositoryToken",
          data: { name: "InjectRepository" },
        },
        {
          messageId: "noRepositoryToken",
          data: { name: "getRepositoryToken" },
        },
      ],
    },
    {
      code: 'import { "InjectRepository" as IR } from "@mikro-orm/nestjs"; export { "getRepositoryToken" as getToken } from "@nest-boot/database"; void IR;',
      errors: [
        {
          messageId: "noRepositoryToken",
          data: { name: "InjectRepository" },
        },
        {
          messageId: "noRepositoryToken",
          data: { name: "getRepositoryToken" },
        },
      ],
    },
    {
      code: `
        import * as db from "@nest-boot/database";
        type InjectRepoType = db.InjectRepository;
        const value: InjectRepoType = null as never;
        void value;
      `,
      errors: [
        {
          messageId: "noRepositoryToken",
          data: { name: "InjectRepository" },
        },
      ],
    },
    {
      code: `
        import * as nestOrm from "@mikro-orm/nestjs";
        const deco = nestOrm.InjectRepository;
        const token = nestOrm["getRepositoryToken"];
        void deco;
        void token;
      `,
      errors: [
        {
          messageId: "noRepositoryToken",
          data: { name: "InjectRepository" },
        },
        {
          messageId: "noRepositoryToken",
          data: { name: "getRepositoryToken" },
        },
      ],
    },
    {
      code: `
        import * as db from "@nest-boot/database";
        const { InjectRepository: InjectRepo, getRepositoryToken } = db;
        void InjectRepo;
        void getRepositoryToken;
      `,
      errors: [
        {
          messageId: "noRepositoryToken",
          data: { name: "InjectRepository" },
        },
        {
          messageId: "noRepositoryToken",
          data: { name: "getRepositoryToken" },
        },
      ],
    },
    {
      code: 'type InjectRepo = typeof import("@nest-boot/database").InjectRepository;',
      errors: [
        {
          messageId: "noRepositoryToken",
          data: { name: "InjectRepository" },
        },
      ],
    },
    {
      code: `
        import { EntityManager } from "@mikro-orm/core";
        class User {}
        function getRepo(em: EntityManager) {
          return em.getRepository(User);
        }
      `,
      errors: [
        {
          messageId: "noGetRepository",
          data: { method: "getRepository" },
        },
      ],
    },
    {
      code: `
        import { EntityManager } from "@mikro-orm/postgresql";
        class User {}
        function getRepo(em: EntityManager, optionalEm?: EntityManager) {
          em.repo(User);
          return optionalEm?.getRepository(User);
        }
      `,
      errors: [
        {
          messageId: "noGetRepository",
          data: { method: "repo" },
        },
        {
          messageId: "noGetRepository",
          data: { method: "getRepository" },
        },
      ],
    },
    {
      code: `
        import { MikroORM } from "@mikro-orm/postgresql";
        class User {}
        function getRepo(orm: MikroORM) {
          return orm.em.getRepository(User);
        }
      `,
      errors: [
        {
          messageId: "noGetRepository",
          data: { method: "getRepository" },
        },
      ],
    },
    {
      code: `
        import { SqlEntityManager } from "@mikro-orm/sql";
        class User {}
        function getRepo(em: SqlEntityManager) {
          return em.getRepository(User);
        }
      `,
      errors: [
        {
          messageId: "noGetRepository",
          data: { method: "getRepository" },
        },
      ],
    },
  ],
});

describe("database-no-repository-lookup without TypeScript parser services", () => {
  it("reports direct token imports and ignores member calls safely", () => {
    const linter = new TSESLint.Linter();
    const messages = linter.verify(
      [
        'import { InjectRepository } from "@mikro-orm/nestjs";',
        'import { getRepositoryToken as customToken } from "./missing.js";',
        'import * as db from "@nest-boot/database";',
        'import * as other from "./other.js";',
        "const { InjectRepository: IR, DatabaseModule, ...rest } = db;",
        "const { Missing } = other;",
        "type QualifiedRepo = db.InjectRepository;",
        "export function check(em) { return em.getRepository(); }",
        "void IR; void DatabaseModule; void rest; void customToken; void Missing;",
      ].join("\n"),
      [
        {
          languageOptions: { parser: tsParser },
          plugins: {
            "nest-boot": {
              rules: { "database-no-repository-lookup": rule },
            },
          },
          rules: { "nest-boot/database-no-repository-lookup": "error" },
        },
      ],
    );
    expect(messages.map((message) => message.messageId)).toEqual([
      "noRepositoryToken",
      "noRepositoryToken",
      "noRepositoryToken",
    ]);
  });
});
