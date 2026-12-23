import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-no-filters.js";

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
  import type { SqlEntityManager } from "@mikro-orm/sql";
  import type { EntityRepository } from "@nest-boot/database";
  declare const em: SqlEntityManager;
  class Book { id!: number; author!: Author; published!: boolean; }
  class Author { id!: number; }
  declare const books: EntityRepository<Book>;
`;

tester.run("database-no-filters", rule, {
  valid: [
    `${setup}
      books.find({ published: true });
      em.find(Book, {}, { filters: false });
      books.count({}, { filters: false });
      em.createQueryBuilder(Book).where({ published: true });
    `,
    `
      import { Filter } from "./decorators.js";
      @Filter() class Search {}
      const input: { filters: string[] } = { filters: ["title"] };
      const client = { addFilter() {}, filters() {}, applyFilters() {} };
      client.addFilter();
      client.filters();
      client.applyFilters();
    `,
  ],
  invalid: [
    {
      code: `
        import { Filter as Active } from "@mikro-orm/decorators/legacy";
        import * as orm from "@mikro-orm/decorators/es";
        @Active({ name: "active", cond: { deletedAt: null } }) class Book {}
        @orm.Filter({ name: "published", cond: { published: true } }) class Post {}
      `,
      errors: [{ messageId: "restricted" }, { messageId: "restricted" }],
    },
    {
      code: `${setup}
        import { OneToMany, ManyToMany } from "@mikro-orm/decorators/legacy";
        class Library {
          @OneToMany(() => Book, "author", { filters: ["published"] }) books: unknown;
          @ManyToMany({ entity: () => Book, filters: { published: true } }) saved: unknown;
        }
      `,
      errors: [{ messageId: "restricted" }, { messageId: "restricted" }],
    },
    {
      code: `${setup}
        import type { FindOptions } from "@mikro-orm/core";
        const filters = { active: false };
        books.find({}, { filters });
        em.count(Book, {}, { "filters": ["published"] });
        const options: FindOptions<Book> = { filters: { active: true } };
      `,
      errors: [
        { messageId: "restricted" },
        { messageId: "restricted" },
        { messageId: "restricted" },
      ],
    },
    {
      code: `${setup}
        em.fork().addFilter({ name: "active", cond: { published: true } });
        em["setFilterParams"]("active", {});
        em.applyFilters(Book, {}, {}, "read");
        em.createQueryBuilder(Book).applyFilters();
      `,
      errors: Array.from({ length: 4 }, () => ({
        messageId: "restricted" as const,
      })),
    },
    {
      code: `${setup}
        import { EntitySchema, p } from "@mikro-orm/core";
        new EntitySchema({
          class: Book,
          properties: {
            id: { type: "number", primary: true },
            author: { kind: "m:1", entity: () => Author, filters: ["active"] },
            published: { type: "boolean" },
          },
        });
        p.manyToOne(Author).filters(["active"]);
      `,
      errors: [{ messageId: "restricted" }, { messageId: "restricted" }],
    },
    {
      code: `
        import { defineEntity, p } from "@mikro-orm/core";
        import { defineConfig } from "@mikro-orm/postgresql";
        defineConfig({ filters: { published: { cond: { published: true } } } });
        defineEntity({
          name: "Book",
          properties: { id: p.integer().primary(), published: p.boolean() },
          filters: { published: { cond: { published: true } } },
        });
      `,
      errors: [{ messageId: "restricted" }, { messageId: "restricted" }],
    },
  ],
});
