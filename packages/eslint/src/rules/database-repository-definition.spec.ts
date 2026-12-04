import path from "node:path";

import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { TSESLint } from "@typescript-eslint/utils";

import rule from "./database-repository-definition.js";

const dbImport =
  'import { BaseEntity, EntityRepository, mixinLoadBy, Repository } from "@nest-boot/database";';
const entityImport = 'import { Entity } from "@mikro-orm/decorators/legacy";';
const nestImport = 'import { Injectable } from "@nestjs/common";';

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

typedRuleTester.run("database-repository-definition", rule, {
  valid: [
    `
      ${dbImport}
      ${entityImport}
      @Entity()
      class User extends BaseEntity {}
      @Repository(User)
      class UserRepository extends EntityRepository<User> {}
    `,
    `
      ${dbImport}
      ${entityImport}
      @Entity()
      class User extends BaseEntity {
        email!: string;
        code!: string;
      }
      @Repository(User)
      class UserRepository extends mixinLoadBy(
        mixinLoadBy(EntityRepository<User>, "email"),
        "code",
      ) {}
    `,
    `
      ${dbImport}
      import { User } from "./user.entity.js";
      @Repository(User)
      class UserRepository extends EntityRepository<User> {}
    `,
    `
      ${dbImport}
      import { User as AccountUser } from "./user.entity.js";
      @Repository(AccountUser)
      class UserRepository extends EntityRepository<AccountUser> {}
    `,
    `
      import * as db from "@nest-boot/database";
      import * as entities from "./entities.js";
      @db.Repository(entities.User)
      class UserRepository extends db.EntityRepository<entities.User> {}
    `,
    `
      ${dbImport}
      abstract class BaseTenantRepository<T extends BaseEntity> extends EntityRepository<T> {}
      @Repository(Account)
      class AccountRepository extends BaseTenantRepository<Account> {}
      class Account extends BaseEntity {}
    `,
    `
      import type { Type } from "@nestjs/common";
      ${dbImport}
      function wrapRepo<TBase extends Type<EntityRepository<any>>>(base: TBase) {
        class WrappedRepository extends (base as Type<EntityRepository>) {}
        return WrappedRepository;
      }
      void wrapRepo;
    `,
    `
      ${dbImport}
      @Repository(User)
      class UserRepository extends EntityRepository {}
      class User extends BaseEntity {}
    `,
    `
      import { Entity } from "typeorm";
      @Entity({ repository: () => CustomRepository })
      class CustomEntity {}
      class CustomRepository {}
    `,
    `
      ${nestImport}
      @Injectable()
      class UserService {}
    `,
    `
      class EntityRepository {}
      class LocalSub extends EntityRepository {}
    `,
    `
      ${dbImport}
      ${entityImport}
      @Entity("users")
      class LegacyNamedEntity {}
      @Repository()
      class EmptyArgRepo extends EntityRepository {}
      void LegacyNamedEntity;
      void EmptyArgRepo;
    `,
  ],
  invalid: [
    {
      code: `
        ${entityImport}
        @Entity({ repository: () => UserRepository })
        class User {}
        class UserRepository {}
      `,
      errors: [{ messageId: "noEntityRepositoryOption" }],
    },
    {
      code: `
        import { Entity as OrmEntity } from "@mikro-orm/decorators/es";
        @OrmEntity({ repository: () => UserRepository })
        class User {}
        class UserRepository {}
      `,
      errors: [{ messageId: "noEntityRepositoryOption" }],
    },
    {
      code: `
        ${dbImport}
        class User extends BaseEntity {}
        class UserRepository extends EntityRepository<User> {}
      `,
      errors: [{ messageId: "missingDecorator" }],
    },
    {
      code: `
        ${dbImport}
        class User extends BaseEntity {
          email!: string;
        }
        class UserRepository extends mixinLoadBy(EntityRepository<User>, "email") {}
      `,
      errors: [{ messageId: "missingDecorator" }],
    },
    {
      code: `
        ${dbImport}
        class User extends BaseEntity {}
        @Repository(User)
        class UserRepository {}
      `,
      errors: [{ messageId: "missingBaseClass" }],
    },
    {
      code: `
        ${dbImport}
        class SqlEntityRepository<T> {
          constructor(_em: unknown, _entity: T) {}
        }
        class User extends BaseEntity {}
        @Repository(User)
        class UserRepository extends SqlEntityRepository<User> {}
      `,
      errors: [{ messageId: "missingBaseClass" }],
    },
    {
      code: `
        ${dbImport}
        ${nestImport}
        class User extends BaseEntity {}
        @Injectable()
        @Repository(User)
        class UserRepository extends EntityRepository<User> {}
      `,
      errors: [{ messageId: "noInjectable" }],
    },
    {
      code: `
        ${dbImport}
        ${nestImport}
        class User extends BaseEntity {}
        @Injectable()
        @Repository(User)
        class AccountRepository extends EntityRepository<User> {}
      `,
      errors: [
        { messageId: "noInjectable" },
        {
          messageId: "repositoryName",
          data: { entityName: "User", expectedName: "UserRepository" },
        },
      ],
    },
    {
      code: `
        ${dbImport}
        class User extends BaseEntity {}
        @Repository(User)
        export default class extends EntityRepository<User> {}
      `,
      errors: [
        {
          messageId: "repositoryName",
          data: { entityName: "User", expectedName: "UserRepository" },
        },
      ],
    },
    {
      code: `
        ${dbImport}
        import { User as AccountUser } from "./user.entity.js";
        @Repository(AccountUser)
        class AccountUserRepository extends EntityRepository<AccountUser> {}
      `,
      errors: [
        {
          messageId: "repositoryName",
          data: { entityName: "User", expectedName: "UserRepository" },
        },
      ],
    },
    {
      code: `
        ${dbImport}
        class User extends BaseEntity {}
        class Post extends BaseEntity {}
        @Repository(User)
        class UserRepository extends EntityRepository<Post> {}
      `,
      errors: [
        {
          messageId: "mismatchedEntityType",
          data: { actualName: "Post", expectedName: "User" },
        },
      ],
    },
    {
      code: `
        ${dbImport}
        class User extends BaseEntity {}
        class Post extends BaseEntity {
          slug!: string;
        }
        @Repository(User)
        class UserRepository extends mixinLoadBy(EntityRepository<Post>, "slug") {}
      `,
      errors: [
        {
          messageId: "mismatchedEntityType",
          data: { actualName: "Post", expectedName: "User" },
        },
      ],
    },
    {
      code: `
        ${dbImport}
        import { User } from "./user.entity.js";
        import { Post } from "./post.entity.js";
        @Repository(User)
        class UserRepository extends EntityRepository<Post> {}
      `,
      errors: [
        {
          messageId: "mismatchedEntityType",
          data: { actualName: "Post", expectedName: "User" },
        },
      ],
    },
  ],
});

describe("database-repository-definition without TypeScript parser services", () => {
  it("reports missing @Repository and @Entity({ repository }) without crashing", () => {
    const linter = new TSESLint.Linter();
    const messages = linter.verify(
      [
        'import { Entity } from "@mikro-orm/decorators/legacy";',
        'import { EntityRepository } from "@nest-boot/database";',
        "@Entity({ repository: () => UserRepository }) class User {}",
        "class UserRepository extends EntityRepository<User> {}",
      ].join("\n"),
      [
        {
          languageOptions: { parser: tsParser },
          plugins: {
            "nest-boot": {
              rules: { "database-repository-definition": rule },
            },
          },
          rules: { "nest-boot/database-repository-definition": "error" },
        },
      ],
    );
    expect(messages.map((message) => message.messageId)).toEqual([
      "noEntityRepositoryOption",
      "missingDecorator",
    ]);
  });
});
