import path from "node:path";

import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { TSESLint } from "@typescript-eslint/utils";

import rule from "./database-prefer-repository.js";

const header = `
  import { EntityManager, type EventSubscriber, type FlushEventArgs, type Loaded, LockMode, type Ref, type Reference, type Selected } from "@mikro-orm/core";
  import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";
  import type { SqlEntityManager } from "@mikro-orm/sql";
  import { BaseEntity, EntityRepository, Repository } from "@nest-boot/database";
`;

const setup = `
  ${header}
  @Entity()
  class Organization extends BaseEntity {
    id!: string;
  }
  @Entity()
  class User extends BaseEntity {
    id!: string;
    @ManyToOne(() => Organization, { nullable: true })
    organization?: Organization | null;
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
    // Non-service helpers may use EntityManager for entities without a dedicated repository.
    `
      ${setup}
      class AuditHelper {
        constructor(private readonly em: EntityManager) {}
        async manage(log: AuditLog) {
          const created = this.em.create(AuditLog, { id: "1" });
          this.em.assign(created, { id: "2" });
          this.em.getReference(AuditLog, "1");
          await this.em.populate([log], []);
          return this.em.find(AuditLog, {});
        }
      }
    `,
    // EntityManager-only UoW lifecycle methods remain allowed even for repository-backed entities.
    `
      ${setup}
      class UserService {
        constructor(
          private readonly em: EntityManager,
          private readonly userRepository: UserRepository,
        ) {}
        async save(user: User) {
          const created = this.userRepository.create({ id: "1" });
          this.userRepository.assign(created, { id: "2" });
          this.em.persist(created);
          this.em.remove(user);
          await this.em.lock(user, LockMode.PESSIMISTIC_WRITE);
          await this.em.refresh(user);
          await this.em.flush();
        }
      }
    `,
    // Direct EntityManager calls inside @mikro-orm EventSubscriber implementations are allowed.
    `
      ${setup}
      class UserSubscriber implements EventSubscriber {
        onFlush({ em }: FlushEventArgs): void {
          em.create(User, { id: "1" });
        }
      }
      type SubscriberAlias = EventSubscriber;
      class AliasedSubscriber implements SubscriberAlias {
        onFlush({ em }: FlushEventArgs): void {
          em.find(User, {});
        }
      }
      void AliasedSubscriber;
    `,
    // Direct EntityManager calls inside EntityRepository subclasses (even without @Repository) are allowed.
    `
      ${setup}
      abstract class BaseCustomRepo<T extends BaseEntity> extends EntityRepository<T> {}
      class ConcreteDirectRepo extends EntityRepository<User> {
        listDirect(em: EntityManager) {
          return em.find(User, {});
        }
      }
      class ConcreteSubRepo extends BaseCustomRepo<User> {
        listViaBase(em: EntityManager) {
          return em.find(User, {});
        }
      }
      void ConcreteDirectRepo;
      void ConcreteSubRepo;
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
      class RawQueryHelper {
        constructor(private readonly em: SqlEntityManager) {}
        build() {
          const args = [User, {}] as const;
          this.em.find(...args);
          (this.em as unknown as { find: (x: unknown) => void }).find(null);
          return this.em.createQueryBuilder("user");
        }
      }
    `,
    // Files without any @Repository declarations exit early safely.
    `
      ${header}
      function queryWithoutRepos(em: EntityManager) {
        return em.find(Object as never, {});
      }
    `,
    // Nullable constructable expression with null type leaf does not crash.
    `
      ${setup}
      function queryNullableCtor(em: EntityManager) {
        const ctor: typeof User | null = null;
        return em.find(ctor as never, {});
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
      filename: "audit.service.ts",
      code: `${header}
        @Entity() class AuditLog extends BaseEntity {}
        function save(em: EntityManager, entry: AuditLog) {
          return em.transactional(async tx => {
            tx.create(AuditLog, {});
            tx.assign(entry, {});
            await tx["findOne"](AuditLog, {});
            await tx.nativeDelete(AuditLog, {});
            await tx.flush();
          });
        }`,
      errors: Array.from({ length: 4 }, () => ({
        messageId: "requireRepository" as const,
      })),
    },
    {
      code: `${header}
        class AuditService {
          read(em: SqlEntityManager) { return em.execute("select 1"); }
        }`,
      errors: [{ messageId: "requireRepository" }],
    },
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
    {
      code: `
        ${setup}
        class UserService {
          constructor(private readonly em: EntityManager) {}
          async mutations(
            user: User,
            selectedUser: Selected<User, never, "id">,
            loadedUser: Loaded<User, "organization">,
            partialUser: Partial<User>,
            userRef: Ref<User>,
            userReference: Reference<User>,
            usersSet: Set<User>,
          ) {
            this.em.create(User, { id: "1" });
            this.em.getReference(User, "1");
            this.em.map(User, { id: "1" });
            this.em.canPopulate(User, "organization");
            this.em.merge(User, { id: "1" });
            this.em.merge(user);
            this.em.assign(user, { id: "2" });
            this.em.assign(selectedUser, { id: "3" });
            this.em.assign(loadedUser, { id: "4" });
            this.em.assign(partialUser, { id: "5" });
            await this.em.populate(user, ["organization"]);
            await this.em.populate([user], ["organization"]);
            await this.em.populate(userReference, ["organization"]);
            await this.em.populate(usersSet, ["organization"]);
            await this.em.insert(user);
            await this.em.insertMany([user]);
            await this.em.upsert(user);
            await this.em.upsertMany([userRef]);
          }
        }
      `,
      errors: [
        {
          messageId: "preferRepository",
          data: {
            method: "create",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "getReference",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "map",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "canPopulate",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "merge",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "merge",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "assign",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "assign",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "assign",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "assign",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "populate",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "populate",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "populate",
            entityName: "User",
            repositoryName: "UserRepository",
          },
        },
        {
          messageId: "preferRepository",
          data: {
            method: "populate",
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
      ],
    },
    {
      code: `
        ${header}
        namespace Scoped {
          @Entity()
          export class ScopedUser extends BaseEntity {
            id!: string;
          }
          @Repository(ScopedUser)
          export class ScopedUserRepository extends EntityRepository<ScopedUser> {}
        }
        function query(em: EntityManager) {
          return em.findOne(Scoped.ScopedUser, { id: "1" });
        }
      `,
      errors: [
        {
          messageId: "preferRepository",
          data: {
            method: "findOne",
            entityName: "ScopedUser",
            repositoryName: "ScopedUserRepository",
          },
        },
      ],
    },
    {
      code: `
        ${setup}
        function queryOptional(em: EntityManager | null) {
          return em?.find(User, {});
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
  ],
});

describe("database-prefer-repository without TypeScript parser services", () => {
  it("skips checks gracefully when TypeScript type information is unavailable", () => {
    const linter = new TSESLint.Linter();
    const messages = linter.verify(
      [
        header,
        "class User extends BaseEntity {}",
        "@Repository(User) class UserRepository extends EntityRepository<User> {}",
        "function query(em: EntityManager) { return em.findOne(User, { id: '1' }); }",
      ].join("\n"),
      [
        {
          languageOptions: { parser: tsParser },
          plugins: {
            "nest-boot": {
              rules: { "database-prefer-repository": rule },
            },
          },
          rules: { "nest-boot/database-prefer-repository": "error" },
        },
      ],
    );
    expect(messages).toEqual([]);
  });
});
