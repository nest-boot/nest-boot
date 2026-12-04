import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { TSESLint } from "@typescript-eslint/utils";
import { ESLint } from "eslint";

import nestBoot from "../index.js";
import rule from "./database-repository-registration.js";

const header = `
  import { BaseEntity, DatabaseModule, EntityRepository, Repository } from "@nest-boot/database";
  import { Module } from "@nestjs/common";
`;

const entitiesSetup = `
  ${header}
  class User extends BaseEntity {}
  class Post extends BaseEntity {}
  class Tag extends BaseEntity {}
  @Repository(User)
  class UserRepository extends EntityRepository<User> {}
  @Repository(Post)
  class PostRepository extends EntityRepository<Post> {}
  class UserService {}
`;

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

typedRuleTester.run("database-repository-registration", rule, {
  valid: [
    `
      ${entitiesSetup}
      @Module({
        imports: [DatabaseModule.forFeature({ repositories: [UserRepository] })],
        providers: [UserService],
      })
      class UserModule {}
    `,
    `
      ${entitiesSetup}
      @Module({
        imports: [
          DatabaseModule.forFeature({
            entities: [Tag],
            repositories: [UserRepository],
          }),
        ],
        providers: [
          { provide: UserRepository, useValue: {} },
          { provide: PostRepository, useFactory: () => ({}) },
          { provide: "ALIAS", useExisting: UserService },
        ],
      })
      class UserModule {}
    `,
    `
      ${entitiesSetup}
      @Module({
        imports: [
          DatabaseModule.forFeatureAsync({
            repositories: [UserRepository],
            useFactory: () => ({ entities: [User] }),
          }),
        ],
      })
      class AsyncModule {}
    `,
    `
      @Module({ providers: [UserRepository] })
      class UnimportedModule {}
      class UserRepository {}
    `,
    `
      import { Module } from "@nestjs/common";
      import { UserRepository } from "./user.repository.js";
      @Module({ providers: [UserRepository] })
      class UnknownExternalRepoModule {}
    `,
    `
      ${entitiesSetup}
      @Module()
      class BareModule {}
      const extraProviders = [UserService];
      @Module({ providers: [...extraProviders] })
      class SpreadProvidersModule {}
      @Module({
        imports: [
          DatabaseModule.forFeature(),
          DatabaseModule.forFeature({
            entities: [Tag],
            repositories: [UserService as never],
          }),
        ],
      })
      class IgnoredFeatureModule {}
      void BareModule;
      void SpreadProvidersModule;
      void IgnoredFeatureModule;
    `,
  ],
  invalid: [
    {
      code: `
        ${entitiesSetup}
        @Module({
          providers: [UserService, UserRepository],
        })
        class UserModule {}
      `,
      errors: [
        {
          messageId: "noProviderRegistration",
          data: { name: "UserRepository" },
        },
      ],
    },
    {
      code: `
        ${entitiesSetup}
        @Module({
          providers: [{ provide: "USER_REPO", useClass: UserRepository }],
        })
        class UserModule {}
      `,
      errors: [
        {
          messageId: "noProviderRegistration",
          data: { name: "UserRepository" },
        },
      ],
    },
    {
      code: `
        ${header}
        @Module({
          providers: [EntityRepository],
        })
        class GenericRepoModule {}
      `,
      errors: [
        {
          messageId: "noProviderRegistration",
          data: { name: "EntityRepository" },
        },
      ],
    },
    {
      code: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              entities: [User],
              repositories: [UserRepository],
            }),
          ],
        })
        class UserModule {}
      `,
      output: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              repositories: [UserRepository],
            }),
          ],
        })
        class UserModule {}
      `,
      errors: [
        {
          messageId: "redundantEntity",
          data: { entityName: "User", repositoryName: "UserRepository" },
        },
      ],
    },
    {
      code: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              repositories: [UserRepository],
              entities: [User],
            }),
          ],
        })
        class UserModule {}
      `,
      output: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              repositories: [UserRepository],
            }),
          ],
        })
        class UserModule {}
      `,
      errors: [
        {
          messageId: "redundantEntity",
          data: { entityName: "User", repositoryName: "UserRepository" },
        },
      ],
    },
    {
      code: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              entities: [User, Tag],
              repositories: [UserRepository],
            }),
          ],
        })
        class UserModule {}
      `,
      output: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              entities: [Tag],
              repositories: [UserRepository],
            }),
          ],
        })
        class UserModule {}
      `,
      errors: [
        {
          messageId: "redundantEntity",
          data: { entityName: "User", repositoryName: "UserRepository" },
        },
      ],
    },
    {
      code: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              entities: [User, Post],
              repositories: [UserRepository, PostRepository],
            }),
          ],
        })
        class UserModule {}
      `,
      output: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              repositories: [UserRepository, PostRepository],
            }),
          ],
        })
        class UserModule {}
      `,
      errors: [
        {
          messageId: "redundantEntity",
          data: { entityName: "User", repositoryName: "UserRepository" },
        },
        {
          messageId: "redundantEntity",
          data: { entityName: "Post", repositoryName: "PostRepository" },
        },
      ],
    },
    {
      code: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              entities: [/* keep */ User],
              repositories: [UserRepository],
            }),
          ],
        })
        class UserModule {}
      `,
      output: null,
      errors: [
        {
          messageId: "redundantEntity",
          data: { entityName: "User", repositoryName: "UserRepository" },
        },
      ],
    },
    {
      code: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              repositories: [UserRepository],
              entities: [User]
            }),
          ],
        })
        class UserModuleNoTrailingComma {}
      `,
      output: `
        ${entitiesSetup}
        @Module({
          imports: [
            DatabaseModule.forFeature({
              repositories: [UserRepository]
            }),
          ],
        })
        class UserModuleNoTrailingComma {}
      `,
      errors: [
        {
          messageId: "redundantEntity",
          data: { entityName: "User", repositoryName: "UserRepository" },
        },
      ],
    },
    {
      code: `
        ${entitiesSetup}
        const moreEntities = [Tag];
        @Module({
          imports: [
            DatabaseModule.forFeature({
              entities: [...moreEntities, /* keep */ User, Tag],
              repositories: [UserRepository],
            }),
          ],
        })
        class UserModuleWithCommentedElement {}
      `,
      output: null,
      errors: [
        {
          messageId: "redundantEntity",
          data: { entityName: "User", repositoryName: "UserRepository" },
        },
      ],
    },
  ],
});

describe("database-repository-registration without TypeScript parser services", () => {
  it("detects provider registrations and redundant entities on single-file AST", () => {
    const linter = new TSESLint.Linter();
    const messages = linter.verify(
      [
        header,
        'import * as models from "./models.js";',
        'import { ExternalRepository } from "./external.repository.js";',
        "class User extends BaseEntity {}",
        "@Repository(User) class UserRepository extends EntityRepository<User> {}",
        "@Module({ imports: [DatabaseModule.forFeature({ entities: [models.User, User], repositories: [ExternalRepository, UserRepository] })], providers: [UserRepository] })",
        "class UserModule {}",
      ].join("\n"),
      [
        {
          languageOptions: { parser: tsParser },
          plugins: {
            "nest-boot": {
              rules: { "database-repository-registration": rule },
            },
          },
          rules: { "nest-boot/database-repository-registration": "error" },
        },
      ],
    );
    expect(messages.map((message) => message.messageId)).toEqual([
      "redundantEntity",
      "redundantEntity",
      "noProviderRegistration",
    ]);
  });
});

describe("database-repository-registration across typed files", () => {
  it("resolves cross-file @Repository targets for forFeature and providers", async () => {
    const packageRoot = path.resolve(import.meta.dirname, "../..");
    const cwd = mkdtempSync(path.join(packageRoot, ".eslint-reg-unit-"));
    try {
      mkdirSync(path.join(cwd, "node_modules/@nest-boot/database"), {
        recursive: true,
      });
      mkdirSync(path.join(cwd, "node_modules/@nestjs/common"), {
        recursive: true,
      });
      mkdirSync(path.join(cwd, "src"), { recursive: true });

      writeFileSync(
        path.join(cwd, "package.json"),
        JSON.stringify({ private: true, type: "module" }),
      );
      writeFileSync(
        path.join(cwd, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            experimentalDecorators: true,
          },
          include: ["src/**/*.ts"],
        }),
      );
      writeFileSync(
        path.join(cwd, "node_modules/@nest-boot/database/package.json"),
        JSON.stringify({ name: "@nest-boot/database", types: "./index.d.ts" }),
      );
      writeFileSync(
        path.join(cwd, "node_modules/@nest-boot/database/index.d.ts"),
        [
          "export class BaseEntity {}",
          "export class EntityRepository<T extends object = BaseEntity> { _t?: T; }",
          "export function Repository(entity: unknown): ClassDecorator { return () => {}; }",
          "export const DatabaseModule = { forFeature: (_opts: unknown) => ({}) };",
        ].join("\n"),
      );
      writeFileSync(
        path.join(cwd, "node_modules/@nestjs/common/package.json"),
        JSON.stringify({ name: "@nestjs/common", types: "./index.d.ts" }),
      );
      writeFileSync(
        path.join(cwd, "node_modules/@nestjs/common/index.d.ts"),
        "export function Module(_metadata?: unknown): ClassDecorator { return () => {}; }\n",
      );

      writeFileSync(
        path.join(cwd, "src/user.entity.ts"),
        'import { BaseEntity } from "@nest-boot/database";\nexport class User extends BaseEntity {}\nexport class Post extends BaseEntity {}\n',
      );
      writeFileSync(
        path.join(cwd, "src/user.repository.ts"),
        [
          'import { EntityRepository, Repository } from "@nest-boot/database";',
          'import { User } from "./user.entity.js";',
          "@Repository(User)",
          "export class UserRepository extends EntityRepository<User> {}",
        ].join("\n"),
      );
      writeFileSync(
        path.join(cwd, "src/post.repository.ts"),
        [
          'import * as db from "@nest-boot/database";',
          'import { Post } from "./user.entity.js";',
          "@db.Repository(Post)",
          "export class PostRepository extends db.EntityRepository<Post> {}",
        ].join("\n"),
      );
      const moduleFile = path.join(cwd, "src/user.module.ts");
      writeFileSync(
        moduleFile,
        [
          'import { DatabaseModule } from "@nest-boot/database";',
          'import { Module } from "@nestjs/common";',
          'import { Post, User } from "./user.entity.js";',
          'import { PostRepository } from "./post.repository.js";',
          'import { UserRepository } from "./user.repository.js";',
          "@Module({",
          "  imports: [",
          "    DatabaseModule.forFeature({",
          "      entities: [User, Post],",
          "      repositories: [UserRepository, PostRepository],",
          "    }),",
          "  ],",
          "  providers: [UserRepository],",
          "})",
          "export class UserModule {}",
        ].join("\n"),
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: [
          {
            files: ["**/*.ts"],
            languageOptions: {
              parser: tsParser,
              parserOptions: { projectService: true },
            },
            plugins: {
              "nest-boot": nestBoot,
            },
            rules: { "nest-boot/database-repository-registration": "error" },
          },
        ],
      });

      const [result] = await eslint.lintFiles([moduleFile]);
      expect(result?.messages.map((message) => message.messageId)).toEqual([
        "redundantEntity",
        "redundantEntity",
        "noProviderRegistration",
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
