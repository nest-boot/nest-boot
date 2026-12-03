import path from "node:path";

import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { TSESLint } from "@typescript-eslint/utils";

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
  ],
});

describe("database-repository-registration without TypeScript parser services", () => {
  it("detects provider registrations and redundant entities on single-file AST", () => {
    const linter = new TSESLint.Linter();
    const messages = linter.verify(
      [
        header,
        "class User extends BaseEntity {}",
        "@Repository(User) class UserRepository extends EntityRepository<User> {}",
        "@Module({ imports: [DatabaseModule.forFeature({ entities: [User], repositories: [UserRepository] })], providers: [UserRepository] })",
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
      "noProviderRegistration",
    ]);
  });
});
