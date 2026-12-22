import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-prefer-unit-of-work.js";

const tester = new RuleTester({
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

const setup = `
  import { EntityRepository } from "@nest-boot/database";
  import type { SqlEntityManager } from "@mikro-orm/sql";
  class Book { id!: number; title!: string; }
  class Books extends EntityRepository<Book> {}
  declare const books: Books;
  declare const em: SqlEntityManager;
  const qb = books.createQueryBuilder();
`;

tester.run("database-prefer-unit-of-work", rule, {
  valid: [
    `${setup}
      const book = books.create({ id: 1, title: "A" });
      books.assign(book, { title: "B" });
      em.persist(book);
      em.remove(book);
      em.flush();
      books.findOne({ id: 1 });
      books.find({});
      qb.clone().select("*").execute();
      em.execute("select 1");
    `,
    `
      class QueryBuilder { update() {} }
      new QueryBuilder().update();
      new Map().delete("x");
      class DatabaseDriver { nativeUpdateMany() {} }
      new DatabaseDriver().nativeUpdateMany();
      const repo = { insert() {}, upsert() {}, nativeDelete() {} };
      repo.insert();
      repo.upsert();
      repo.nativeDelete();
      declare const unknown: any;
      unknown.insert();
    `,
  ],
  invalid: [
    {
      code: `${setup}
        const driver = em.getDriver();
        driver.nativeInsert(Book, { id: 1 });
        driver.nativeInsertMany(Book, [{ id: 2 }]);
        driver.nativeUpdate(Book, { id: 1 }, { title: "a" });
        driver.nativeUpdateMany(Book, [{ id: 2 }], [{ title: "b" }]);
        driver.nativeDelete(Book, { id: 1 });
        driver.nativeClone(Book, { id: 2 });
      `,
      errors: Array.from({ length: 6 }, () => ({
        messageId: "restricted" as const,
      })),
    },
    {
      code: `
        import type { EntityManager } from "@mikro-orm/core";
        declare const em: EntityManager;
        em.getDriver().nativeDelete("Book", { id: 1 });
      `,
      errors: [{ messageId: "restricted" }],
    },
    ...["books", "em"].flatMap((target) => {
      const entity = target === "em" ? "Book, " : "";
      const owner = target === "em" ? "EntityManager" : "EntityRepository";
      const book = '{ id: 1, title: "A" }';
      return Object.entries({
        insert: book,
        insertMany: `[${book}]`,
        upsert: book,
        upsertMany: `[${book}]`,
        nativeUpdate: '{ id: 1 }, { title: "B" }',
        nativeDelete: "{ id: 1 }",
      }).map(([method, args]) => ({
        code: `${setup} ${target}.${method}(${entity}${args});`,
        errors: [{ messageId: "restricted" as const, data: { owner, method } }],
      }));
    }),
    ...[
      "insert({})",
      "insertFrom(qb)",
      "update({})",
      "delete()",
      "truncate()",
    ].map((call) => ({
      code: `${setup} qb.${call}.execute();`,
      errors: [{ messageId: "restricted" as const }],
    })),
    {
      code: `${setup}
        const scoped = em.fork();
        scoped.clone(Book, { id: 1 });
        books?.["nativeDelete"]({ id: 1 });
        em.createQueryBuilder(Book).where({ id: 1 }).update({ title: "new" });
      `,
      errors: [
        { messageId: "restricted" },
        { messageId: "restricted" },
        { messageId: "restricted" },
      ],
    },
  ],
});

new RuleTester().run(
  "database-prefer-unit-of-work without type information",
  rule,
  {
    valid: ["books.nativeUpdate({}, {})"],
    invalid: [],
  },
);
