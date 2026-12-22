import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-no-raw-sql.js";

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
  import type { SqlEntityManager as Manager } from "@mikro-orm/sql";
  declare const em: Manager;
  class Book { id!: number; }
`;

tester.run("database-no-raw-sql", rule, {
  valid: [
    `${setup}
      class Books extends EntityRepository<Book> {
        read() { return this.createQueryBuilder().select("*").execute(); }
      }
      em.createQueryBuilder(Book).select("*").execute("get");
      em.createQueryBuilder(Book).update({ id: 2 }).execute();
    `,
    `
      class SqlEntityManager { execute(sql: string) {} }
      new SqlEntityManager().execute("test");
      class SqlDriver { execute(sql: string) {} }
      new SqlDriver().execute("test");
      declare const unknown: any;
      unknown.execute();
    `,
  ],
  invalid: [
    {
      code: `${setup}
        class Books extends EntityRepository<Book> {
          read() { return this.em.execute<Book[]>("select * from book"); }
        }
      `,
      errors: [
        { messageId: "restricted", data: { owner: "SqlEntityManager" } },
      ],
    },
    {
      code: `${setup}
        const scoped = em.fork();
        scoped["execute"]("select 1");
        scoped.getConnection().execute("select 2");
        scoped.getDriver().execute("select 3");
        const connection = scoped.getConnection();
        connection?.execute?.("select 4");
      `,
      errors: [
        { messageId: "restricted" },
        { messageId: "restricted" },
        { messageId: "restricted" },
        { messageId: "restricted" },
      ],
    },
    {
      code: `
        import type { EntityManager } from "@mikro-orm/core";
        declare const em: EntityManager;
        em.getConnection().execute("select 1");
      `,
      errors: [{ messageId: "restricted" }],
    },
  ],
});

new RuleTester().run("database-no-raw-sql without type information", rule, {
  valid: ['em.execute("select 1")'],
  invalid: [],
});
