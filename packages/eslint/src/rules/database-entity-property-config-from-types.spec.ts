import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-entity-property-config-from-types.js";

const ruleTester = new RuleTester({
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

ruleTester.run("database-entity-property-config-from-types", rule, {
  valid: [
    `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity() class Issue { @Property({ type: t.date, nullable: true }) dueDate: string | null = "2026-11-29"; }`,
    `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
type Opt<T> = T;
@Entity() class Issue { @Property({ type: t.date, nullable: true }) dueDate: Opt<string> | null = null; }`,

    `import { Entity } from "@mikro-orm/decorators/legacy";
import { PublishedEntity } from "./test/fixtures/published-entity.js";
@Entity() class Task extends PublishedEntity { declare createdAt: Date; }`,
    `import { Entity, Property as Column } from "@mikro-orm/decorators/legacy";
     class Parent { @Column() createdAt!: Date; }
     @Entity() class Task extends Parent { declare createdAt: Date; }`,

    `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { FullTextType } from "@mikro-orm/postgresql";
import { onFullTextCreate, onFullTextUpdate } from "@nest-boot/database";
@Entity()
class Book {
  @Property({ type: FullTextType, onCreate: onFullTextCreate("search"), onUpdate: onFullTextUpdate("search"), nullable: true })
  search!: string | null;
}`,
    `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
const options = { properties: "search" as const, nullable: true };
@Entity() class Book { @SearchableProperty(options) search!: string | null; }`,
    `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { FullTextType } from "@mikro-orm/postgresql";
@Entity()
class Book {
  @Property({ type: FullTextType, nullable: true })
  search!: string | null;
}`,
    `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { FullTextType as SearchType } from "@mikro-orm/pglite";
@Entity()
class Book {
  @Property({ type: new SearchType("simple") })
  search!: string;
}`,
    /* typescript */ `
      import { Entity } from "@mikro-orm/decorators/legacy";
      import { SearchableProperty as Search } from "@nest-boot/database";

      @Entity()
      class Book {
        @Search({ properties: ["title"], nullable: true })
        title!: string | null;
      }
    `,
    /* typescript */ `
      import { Entity } from "@mikro-orm/decorators/legacy";
      import * as database from "@nest-boot/database";

      @Entity()
      class Book {
        @database.SearchableProperty({ properties: "title" })
        title!: string;
      }
    `,
    // Import migration is outside the field configuration rule's scope.
    'import { Entity, Property } from "@mikro-orm/core";',
    'import * as orm from "@mikro-orm/postgresql"; @orm.Entity() class Thing {}',
    'import type { Opt } from "@mikro-orm/knex";',
    'export { Entity as Model, Property } from "@mikro-orm/core";',
    'export * from "@mikro-orm/core";',
    // Correct string type
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.string })
        name!: string;
      }
    `,
    // Correct nullable configuration
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.string, nullable: true })
        name?: string;
      }
    `,
    // Using Opt<T> type with initializer
    /* typescript */ `
      import { Opt } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.boolean })
        isActive: Opt<boolean> = false;
      }
    `,
    // Relation decorators don't need @Property
    /* typescript */ `
      import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";

      @Entity()
      class Post {
        @ManyToOne()
        author!: User;
      }
    `,
    // PrimaryKey needs type configuration
    /* typescript */ `
      import { t } from "@mikro-orm/core";
      import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @PrimaryKey({ type: t.integer })
        id!: number;
      }
    `,
    // Enum type uses @Enum
    /* typescript */ `
      import { Entity, Enum } from "@mikro-orm/decorators/legacy";

      enum Role {
        Admin,
        User
      }

      @Entity()
      class User {
        @Enum({ items: () => Role })
        role!: Role;
      }
    `,
    // Array type
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.array })
        tags!: number[];
      }
    `,
    // boolean type
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.boolean })
        isActive!: boolean;
      }
    `,
    // Date type using t.datetime
    /* typescript */ `
      import { Opt } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.datetime, defaultRaw: 'now()' })
        createdAt: Opt<Date> = new Date();
      }
    `,
    // String type using t.date (calendar value)
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.date })
        birthDate!: string;
      }
    `,
    // String type using t.time (calendar value)
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.time })
        workTime!: string;
      }
    `,
    // Using t.text instead of t.string (valid string type configuration)
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.text })
        description!: string;
      }
    `,
    // Collection<T> is skipped
    /* typescript */ `
      import { Collection } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property()
        posts!: Collection<Post>;
      }
    `,
    // Methods are ignored
    /* typescript */ `
      import { Entity } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        method() {
          return "value";
        }
      }
    `,
    // Non-Entity class is not checked
    /* typescript */ `
      class NotAnEntity {
        field: string;
      }
    `,
  ],
  invalid: [
    ...["date", "time"].map((column) => {
      const code = `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity() class Issue { @Property({ type: t.${column}, nullable: true }) dueAt: Date | null = null; }`;
      return {
        code,
        output: code.replace(`type: t.${column},`, "type: t.datetime,"),
        errors: [{ messageId: "alignPropertyDecoratorWithTsType" as const }],
      };
    }),

    ...[
      [
        "@Property({ type: t.date, nullable: true })",
        "Marker<string> | null",
        "string | null",
      ],
      [
        "@Property({ type: t.date, nullable: true })",
        "Marker<string | null>",
        "string | null",
      ],
      [
        "@ManyToOne(() => Item, { ref: true, nullable: true })",
        "Marker<Ref<Item>> | null",
        "Ref<Item> | null",
      ],
    ].map(([decorator, before, after]) => {
      const code = `import { t, type Opt as Marker, type Ref } from "@mikro-orm/core";
import { Entity, Property, ManyToOne } from "@mikro-orm/decorators/legacy";
@Entity() class Item { ${decorator} value: ${before} = null; }`;
      return {
        code,
        output: code.replace(before, after),
        errors: [{ messageId: "redundantNullableOpt" as const }],
      };
    }),

    {
      code: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
class Parent { createdAt!: Date; }
@Entity() class Task extends Parent { declare createdAt: Date; }`,
      output: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
class Parent { createdAt!: Date; }
@Entity() class Task extends Parent { @Property({ type: t.datetime })
  declare createdAt: Date; }`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    {
      code: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
declare const Marker: PropertyDecorator;
declare function buildMarker(): () => PropertyDecorator;
class Parent { @Marker @((buildMarker())()) createdAt!: Date; }
@Entity() class Task extends Parent { declare createdAt: Date; }`,
      output: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
declare const Marker: PropertyDecorator;
declare function buildMarker(): () => PropertyDecorator;
class Parent { @Marker @((buildMarker())()) createdAt!: Date; }
@Entity() class Task extends Parent { @Property({ type: t.datetime })
  declare createdAt: Date; }`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    {
      code: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
declare const Parent: new () => { createdAt: Date };
@Entity() class Task extends Parent { declare createdAt: Date; }`,
      output: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
declare const Parent: new () => { createdAt: Date };
@Entity() class Task extends Parent { @Property({ type: t.datetime })
  declare createdAt: Date; }`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    {
      code: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
function Enum(): PropertyDecorator { return () => undefined; }
class Parent { @Enum() createdAt!: Date; }
@Entity() class Task extends Parent { declare createdAt: Date; }`,
      output: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
function Enum(): PropertyDecorator { return () => undefined; }
class Parent { @Enum() createdAt!: Date; }
@Entity() class Task extends Parent { @Property({ type: t.datetime })
  declare createdAt: Date; }`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    {
      code: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
@Entity() class Book { @SearchableProperty<Book>({ "properties": "title", "nullable": true, "hidden": false }) title!: string | null; }`,
      output: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
@Entity() class Book { @SearchableProperty({ "properties": "title", "nullable": true, "hidden": false }) title!: string | null; }`,
      errors: [{ messageId: "alignSearchablePropertyOptions" }],
    },
    {
      code: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
const option = "hidden";
@Entity() class Book { @SearchableProperty({ properties: "title", [option]: false }) title!: string | null; }`,
      output: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
const option = "hidden";
@Entity() class Book { @SearchableProperty({ properties: "title", [option]: false, nullable: true }) title!: string | null; }`,
      errors: [{ messageId: "alignSearchablePropertyOptions" }],
    },
    {
      code: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
@Entity() class Book { @Property<Book>({ type: t.string, /* preserve privacy */ "hidden": true, "onUpdate": book => book.title }) title!: string; }`,
      output: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
@Entity() class Book { @Property({ type: t.string, /* preserve privacy */ "hidden": true, "onUpdate": book => book.title }) title!: string; }`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    {
      code: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
const shared = { hidden: true, onUpdate: (book: Book) => book.title };
@Entity() class Book { @Property<Book>({ ...shared, type: t.string }) title!: string; }`,
      output: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { t } from "@mikro-orm/core";
const shared = { hidden: true, onUpdate: (book: Book) => book.title };
@Entity() class Book { @Property({ ...shared, type: t.string }) title!: string; }`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    {
      code: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
const options = { properties: "search" as const, nullable: true };
@Entity() class Book { @SearchableProperty<Book>(options) search!: string | null; }`,
      output: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
const options = { properties: "search" as const, nullable: true };
@Entity() class Book { @SearchableProperty(options) search!: string | null; }`,
      errors: [{ messageId: "alignSearchablePropertyOptions" }],
    },
    {
      code: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty as Search } from "@nest-boot/database";
@Entity() class Book { @Search<Book>({ /* source */ properties: "search", nullable: true }) search!: string | null; }`,
      output: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty as Search } from "@nest-boot/database";
@Entity() class Book { @Search({ /* source */ properties: "search", nullable: true }) search!: string | null; }`,
      errors: [{ messageId: "alignSearchablePropertyOptions" }],
    },
    {
      code: `import { Entity, Property as Column } from "@mikro-orm/decorators/legacy";
import { FullTextType } from "@mikro-orm/postgresql";
@Entity() class Book {
  @Column<Book>({ type: FullTextType, nullable: true })
  search!: string | null;
}`,
      output: `import { Entity, Property as Column } from "@mikro-orm/decorators/legacy";
import { FullTextType } from "@mikro-orm/postgresql";
@Entity() class Book {
  @Column({ type: FullTextType, nullable: true })
  search!: string | null;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    {
      code: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty as Search } from "@nest-boot/database";
@Entity() class Book {
  @Search<Book>({ properties: "search", hidden: false })
  search!: string | null;
}`,
      output: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty as Search } from "@nest-boot/database";
@Entity() class Book {
  @Search({ properties: "search", hidden: false, nullable: true })
  search!: string | null;
}`,
      errors: [{ messageId: "alignSearchablePropertyOptions" }],
    },
    {
      code: `import * as entities from "@mikro-orm/decorators/legacy";
import * as database from "@nest-boot/database";
@entities.Entity() class Book {
  @database.SearchableProperty<Book>({ properties: ["search"], nullable: true, hidden: false })
  search!: string;
}`,
      output: `import * as entities from "@mikro-orm/decorators/legacy";
import * as database from "@nest-boot/database";
@entities.Entity() class Book {
  @database.SearchableProperty({ properties: ["search"], hidden: false })
  search!: string;
}`,
      errors: [{ messageId: "alignSearchablePropertyOptions" }],
    },
    {
      code: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
@Entity() class Book {
  @SearchableProperty<Book>({ properties: "search", type: FullTextType, index: true, onCreate: () => "custom", onUpdate: () => "custom", hidden: false })
  search!: string | null;
}`,
      output: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
@Entity() class Book {
  @SearchableProperty({ properties: "search", hidden: false, nullable: true })
  search!: string | null;
}`,
      errors: [{ messageId: "alignSearchablePropertyOptions" }],
    },
    {
      code: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
const extras = { hidden: false };
@Entity() class Book {
  @SearchableProperty<Book>({ properties: "search", ...extras })
  search?: string;
}`,
      output: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
const extras = { hidden: false };
@Entity() class Book {
  @SearchableProperty({ properties: "search", ...extras, nullable: true })
  search?: string;
}`,
      errors: [{ messageId: "alignSearchablePropertyOptions" }],
    },
    {
      code: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
import type { Opt } from "@mikro-orm/core";
@Entity() class Book {
  @SearchableProperty({ properties: "search" })
  search: string = "initial";
}`,
      output: `import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
import type { Opt } from "@mikro-orm/core";
@Entity() class Book {
  @SearchableProperty({ properties: "search" })
  search: Opt<string> = "initial";
}`,
      errors: [{ messageId: "useOptTypeForInitializedProperty" }],
    },
    {
      code: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { FullTextType } from "@mikro-orm/postgresql";
import { onFullTextCreate, onFullTextUpdate } from "@nest-boot/database";
@Entity() class Book {
  @Property<Book>({ type: FullTextType, onCreate: onFullTextCreate("search"), onUpdate: onFullTextUpdate("search") })
  search!: string | null;
}`,
      output: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { FullTextType } from "@mikro-orm/postgresql";
import { onFullTextCreate, onFullTextUpdate } from "@nest-boot/database";
@Entity() class Book {
  @Property({ type: FullTextType, onCreate: onFullTextCreate("search"), onUpdate: onFullTextUpdate("search"), nullable: true })
  search!: string | null;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    {
      code: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { FullTextType } from "@mikro-orm/postgresql";
@Entity()
class Book {
  @Property({ type: FullTextType })
  search!: string | null;
}`,
      output: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { FullTextType } from "@mikro-orm/postgresql";
@Entity()
class Book {
  @Property({ type: FullTextType, nullable: true })
  search!: string | null;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // type configuration mismatch
    {
      code: /* typescript */ `
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.float })
          name!: string;
        }
      `,
      output: /* typescript */ `
        import { t } from "@mikro-orm/core";
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.string })
          name!: string;
        }
      `,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // nullable configuration mismatch
    {
      code: /* typescript */ `
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.string })
          name?: string;
        }
      `,
      output: /* typescript */ `
        import { t } from "@mikro-orm/core";
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.string, nullable: true })
          name?: string;
        }
      `,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Has initializer but not using Opt<T>
    {
      code: /* typescript */ `
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.boolean })
          isActive: boolean = false;
        }
      `,
      output: /* typescript */ `
        import { Opt } from "@mikro-orm/core";
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.boolean })
          isActive: Opt<boolean> = false;
        }
      `,
      errors: [{ messageId: "useOptTypeForInitializedProperty" }],
    },
    // Empty @Property() should add type: t.boolean
    {
      code: /* typescript */ `
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property()
          published!: boolean;
        }
      `,
      output: /* typescript */ `
        import { t } from "@mikro-orm/core";
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.boolean })
          published!: boolean;
        }
      `,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Empty @Property() should add type: t.datetime (Date type)
    {
      code: /* typescript */ `
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property()
          createdAt!: Date;
        }
      `,
      output: /* typescript */ `
        import { t } from "@mikro-orm/core";
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.datetime })
          createdAt!: Date;
        }
      `,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Date type with wrong configuration should be fixed to t.datetime
    {
      code: /* typescript */ `
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.string })
          createdAt!: Date;
        }
      `,
      output: /* typescript */ `
        import { t } from "@mikro-orm/core";
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.datetime })
          createdAt!: Date;
        }
      `,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Missing @Property decorator should add one from the TypeScript type
    {
      code: /* typescript */ `import { Entity } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  name!: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  name!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Reuse existing decorator aliases in generated code
    {
      code: /* typescript */ `import { Entity, Property as MikroProperty } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  name!: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property as MikroProperty } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @MikroProperty({ type: t.string })
  name!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Literal initializers without annotations should add Opt<T> and align @Property
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property()
  enabled = true;
}`,
      output: [
        /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.boolean })
  enabled = true;
}`,
        /* typescript */ `import { t, Opt } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.boolean })
  enabled: Opt<boolean> = true;
}`,
      ],
      errors: [
        { messageId: "useOptTypeForInitializedProperty" },
        { messageId: "alignPropertyDecoratorWithTsType" },
      ],
    },
    // Number literal initializers without annotations should infer Opt<number>
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property()
  score = 1;
}`,
      output: [
        /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.float })
  score = 1;
}`,
        /* typescript */ `import { t, Opt } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.float })
  score: Opt<number> = 1;
}`,
      ],
      errors: [
        { messageId: "useOptTypeForInitializedProperty" },
        { messageId: "alignPropertyDecoratorWithTsType" },
      ],
    },
    // String literal initializers without annotations should infer Opt<string>
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property()
  title = "hello";
}`,
      output: [
        /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  title = "hello";
}`,
        /* typescript */ `import { t, Opt } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  title: Opt<string> = "hello";
}`,
      ],
      errors: [
        { messageId: "useOptTypeForInitializedProperty" },
        { messageId: "alignPropertyDecoratorWithTsType" },
      ],
    },
    // Opt import should be inserted when there is no @mikro-orm/core import
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property()
  enabled: boolean = true;
}`,
      output: [
        /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.boolean })
  enabled: boolean = true;
}`,
        /* typescript */ `import { t, Opt } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.boolean })
  enabled: Opt<boolean> = true;
}`,
      ],
      errors: [
        { messageId: "useOptTypeForInitializedProperty" },
        { messageId: "alignPropertyDecoratorWithTsType" },
      ],
    },
    // Opt import should be inserted into multiline @mikro-orm/core imports
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.boolean })
  enabled: boolean = true;
}`,
      output: /* typescript */ `import { Opt } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.boolean })
  enabled: Opt<boolean> = true;
}`,
      errors: [{ messageId: "useOptTypeForInitializedProperty" }],
    },
  ],
});
