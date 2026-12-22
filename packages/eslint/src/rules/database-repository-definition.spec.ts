import path from "node:path";

import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { TSESLint } from "@typescript-eslint/utils";

import rule from "./database-repository-definition.js";

const dbImport =
  'import { BaseEntity, EntityRepository, Repository } from "@nest-boot/database";';
const entityImport = 'import { Entity } from "@mikro-orm/decorators/legacy";';
const nestImport = 'import { Injectable } from "@nestjs/common";';

const typedRuleTester = new RuleTester({
  languageOptions: {
    parserOptions: {
      projectService: {
        allowDefaultProject: ["*.ts*"],
        defaultProject: "test/fixtures/tsconfig.json",
      },
      tsconfigRootDir: path.resolve(import.meta.dirname, "../.."),
    },
  },
});

typedRuleTester.run("database-repository-definition", rule, {
  valid: [
    `
      class Service { getEntityManager() { return 42; } manager() { return this.getEntityManager(); } }
      const repository = { getEntityManager() { return 42; } };
      repository.getEntityManager();
    `,
    `
      import { SqlEntityRepository } from "@mikro-orm/sql";
      class Scoped extends SqlEntityRepository<object> {
        override getEntityManager() { return this.em.fork(); }
      }
      class Child extends Scoped {
        getManager() { return this.getEntityManager(); }
      }
    `,

    `
      ${dbImport}
      import { Inject, Optional } from "./local-decorators.js";
      class User extends BaseEntity {}
      @Repository(User)
      class UserRepository extends EntityRepository<User> {
        static #provide = 1;
        static lookup() { return this.#provide; }
        @Inject() @Optional() inject!: string;
        useFactory() { return this.em; }
      }
    `,
    `
      import { Inject, Optional } from "@nestjs/common";
      class UserService {
        static inject = [];
        @Optional() @Inject("cache") cache?: unknown;
        constructor() {}
      }
    `,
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
      class UserRepository extends EntityRepository<User> {
        findByEmail(email: string) { return this.loadBy("email", email); }
      }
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
        ${dbImport}
        class User extends BaseEntity {}
        @Repository(User)
        class UserRepository extends EntityRepository<User> {}
        class UserService {
          constructor(private readonly users: UserRepository) {}
          run() { return this.users.getEntityManager().fork(); }
        }
      `,
      output: null,
      errors: [{ messageId: "injectEntityManager" }],
    },
    {
      code: `
        import { EntityRepository as Repo } from "@mikro-orm/core";
        declare const repo: Repo<object> | undefined;
        repo?.getEntityManager();
        repo?.["getEntityManager"]();
        repo?.getEntityManager?.();
        const key = "getEntityManager";
        repo?.[key]();
        declare const subset: Pick<Repo<object>, "getEntityManager">;
        subset.getEntityManager();
      `,
      output: null,
      errors: Array.from({ length: 5 }, () => ({
        messageId: "injectEntityManager" as const,
      })),
    },
    {
      code: `
        ${dbImport}
        class User extends BaseEntity {}
        @Repository(User)
        class UserRepository extends EntityRepository<User> {
          fetch() { return this.getEntityManager().isInTransaction(); }
          context = () => this.getEntityManager().getContext();
        }
      `,
      output: `
        ${dbImport}
        class User extends BaseEntity {}
        @Repository(User)
        class UserRepository extends EntityRepository<User> {
          fetch() { return this.em.isInTransaction(); }
          context = () => this.em.getContext();
        }
      `,
      errors: [{ messageId: "preferEm" }, { messageId: "preferEm" }],
    },
    {
      code: `
        import { SqlEntityRepository as Base } from "@mikro-orm/sql";
        abstract class AbstractRepo extends Base<object> {}
        class Concrete extends AbstractRepo {
          task() { return () => this.getEntityManager(); }
        }
      `,
      output: `
        import { SqlEntityRepository as Base } from "@mikro-orm/sql";
        abstract class AbstractRepo extends Base<object> {}
        class Concrete extends AbstractRepo {
          task() { return () => this.em; }
        }
      `,
      errors: [{ messageId: "preferEm" }],
    },
    {
      code: `
        import * as db from "@nest-boot/database";
        abstract class Custom extends db.EntityRepository<db.BaseEntity> {
          read() { return this.getEntityManager(/* keep */); }
          more() { return this["getEntityManager"](); }
        }
      `,
      output: null,
      errors: [{ messageId: "preferEm" }, { messageId: "preferEm" }],
    },

    {
      code: `
        ${dbImport}
        import { Inject } from "@nestjs/common";
        class User extends BaseEntity {}
        @Repository(User)
        class UserRepository extends EntityRepository<User> {
          constructor(@Inject("em") em: any) { super(em, User); }
        }
      `,
      errors: [{ messageId: "noConstructor", line: 7 }],
    },
    {
      code: `
        ${dbImport}
        import { Inject as Dependency } from "@nestjs/common";
        import * as nest from "@nestjs/common";
        class User extends BaseEntity { email!: string; }
        @Repository(User)
        class UserRepository extends EntityRepository<User> {
          @nest.Optional() @Dependency("cache") cache?: unknown;
        }
      `,
      errors: [
        { messageId: "noPropertyInjection", data: { decorator: "Optional" } },
        { messageId: "noPropertyInjection", data: { decorator: "Inject" } },
      ],
    },
    {
      code: `
        ${dbImport}
        const key = "useFactory";
        class User extends BaseEntity {}
        @Repository(User)
        class UserRepository extends EntityRepository<User> {
          static provide = "user";
          static get inject() { return []; }
          static [key]() {}
          static "useClass" = User;
          static ["useExisting"] = User;
          static accessor useValue = 1;
        }
      `,
      errors: [
        "provide",
        "inject",
        "useFactory",
        "useClass",
        "useExisting",
        "useValue",
      ].map((name) => ({
        messageId: "reservedStatic" as const,
        data: { name },
      })),
    },
    {
      code: `
        ${dbImport}
        import { Optional } from "@nestjs/common";
        abstract class SharedRepository<T extends BaseEntity> extends EntityRepository<T> {
          @Optional() client?: unknown;
          constructor(em: any, entity: any) { super(em, entity); }
        }
      `,
      errors: [
        { messageId: "noPropertyInjection", data: { decorator: "Optional" } },
        { messageId: "noConstructor" },
      ],
    },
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
        class Post extends BaseEntity {}
        function wrapRepo<T>(base: T) { return base; }
        @Repository(User)
        class UserRepository extends wrapRepo(EntityRepository<Post>) {}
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
        import { User as AccountUser } from "./user.entity.js";
        import { Post as BlogPost } from "./post.entity.js";
        @Repository(AccountUser)
        class UserRepository extends EntityRepository<BlogPost> {}
      `,
      errors: [
        {
          messageId: "mismatchedEntityType",
          data: { actualName: "BlogPost", expectedName: "AccountUser" },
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
