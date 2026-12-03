import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-prefer-repository.js";

const header = `
  import { EntityManager } from "@mikro-orm/core";
  import { Entity } from "@mikro-orm/decorators/legacy";
  import type { SqlEntityManager } from "@mikro-orm/sql";
  import { BaseEntity, EntityRepository, Repository } from "@nest-boot/database";
`;

const setup = `
  ${header}
  @Entity()
  class User extends BaseEntity {
    id!: string;
  }
  @Entity()
  class AuditLog extends BaseEntity {
    id!: string;
  }
  @Repository(User)
  class UserRepository extends EntityRepository<User> {}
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

typedRuleTester.run("database-prefer-repository", rule, {
  valid: [
    // Entities without a dedicated @Repository may still use EntityManager directly.
    `
      ${setup}
      class AuditService {
        constructor(private readonly em: EntityManager) {}
        list() {
          return this.em.find(AuditLog, {});
        }
      }
    `,
    // Non-query persistence methods remain allowed on EntityManager even for repository-backed entities.
    `
      ${setup}
      class UserService {
        constructor(private readonly em: EntityManager) {}
        create(user: User) {
          const created = this.em.create(User, { id: "1" });
          this.em.assign(created, { id: "2" });
          this.em.persist(created);
          this.em.remove(user);
          return this.em.getReference(User, "1");
        }
      }
    `,
    // Direct EntityManager queries inside @Repository subclasses are allowed.
    `
      ${header}
      @Entity()
      class Account extends BaseEntity {
        id!: string;
      }
      @Repository(Account)
      class AccountRepository extends EntityRepository<Account> {
        constructor(private readonly em: EntityManager) {
          super();
        }
        findAllCustom() {
          return this.em.find(Account, {});
        }
      }
    `,
    // Repository method calls are allowed.
    `
      ${setup}
      class UserService {
        constructor(private readonly userRepository: UserRepository) {}
        findOne(id: string) {
          return this.userRepository.find({ id });
        }
      }
    `,
    // Raw query builder table names do not trigger entity checks.
    `
      ${setup}
      class RawQueryService {
        constructor(private readonly em: SqlEntityManager) {}
        build() {
          return this.em.createQueryBuilder("user");
        }
      }
    `,
    // Non-EntityManager helpers with matching method names are ignored.
    `
      ${setup}
      const store = {
        find(entity: typeof User) {
          return entity;
        },
      };
      store.find(User);
    `,
    // Ignored inside *.repository.ts files.
    {
      filename: "user.repository.ts",
      code: `
        ${setup}
        function helper(em: EntityManager) {
          return em.findOne(User, { id: "1" });
        }
      `,
    },
    // Ignored inside test files.
    {
      filename: "user.service.spec.ts",
      code: `
        ${setup}
        function assertUser(em: EntityManager) {
          return em.findOneOrFail(User, { id: "1" });
        }
      `,
    },
    {
      filename: "user.test.ts",
      code: `
        ${setup}
        function assertUser(em: EntityManager) {
          return em.count(User, {});
        }
      `,
    },
  ],
  invalid: [
    {
      code: `
        ${setup}
        class UserService {
          constructor(private readonly em: EntityManager) {}
          findAll() {
            return this.em.find(User, {});
          }
        }
      `,
      errors: [
        {
          messageId: "preferRepository",
          data: {
            method: "find",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
      ],
    },
    {
      code: `
        ${setup}
        class UserService {
          constructor(private readonly em: EntityManager) {}
          async queries(tx: EntityManager) {
            await this.em.findOne(User, { id: "1" });
            await this.em.findOneOrFail(User, { id: "1" });
            await this.em.findAll(User);
            await this.em.findAndCount(User, {});
            await this.em.findByCursor(User, {});
            await this.em.stream(User);
            await this.em.count(User, {});
            await (this.em as SqlEntityManager).countBy(User, "id");
            await this.em.insert(User, { id: "1" });
            await this.em.insertMany(User, [{ id: "1" }]);
            await this.em.upsert(User, { id: "1" });
            await this.em.upsertMany(User, [{ id: "1" }]);
            await this.em.nativeUpdate(User, { id: "1" }, { id: "2" });
            await this.em.nativeDelete(User, { id: "1" });
            (this.em as SqlEntityManager).createQueryBuilder(User);
            (this.em as SqlEntityManager).qb(User);
            return tx.transactional(async (inner) => inner.findOne(User, { id: "1" }));
          }
        }
      `,
      errors: [
        {
          messageId: "preferRepository",
          data: {
            method: "findOne",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "findOneOrFail",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "findAll",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "findAndCount",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "findByCursor",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "stream",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "count",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "countBy",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "insert",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "insertMany",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "upsert",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "upsertMany",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "nativeUpdate",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "nativeDelete",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "createQueryBuilder",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "qb",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "findOne",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
      ],
    },
    {
      code: `
        ${setup}
        const Entity = User;
        function query(em: EntityManager) {
          return em.findOne(Entity, { id: "1" });
        }
      `,
      errors: [
        {
          messageId: "preferRepository",
          data: {
            method: "findOne",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
      ],
    },
  ],
});
