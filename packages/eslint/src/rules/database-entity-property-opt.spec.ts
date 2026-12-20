import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-entity-property-opt.js";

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

ruleTester.run("database-entity-property-opt", rule, {
  valid: [
    `import {Entity, Property, OneToMany} from "@mikro-orm/decorators/legacy";
import {type Opt, Collection} from "@mikro-orm/core";
@Entity() class Item {
  @Property() enabled: Opt<boolean> = true;
  @Property() dueDate: string | null = "2026-11-29";
  @Property() title!: string;
  @OneToMany() children = new Collection<Item>(this);
}`,
    `import {Entity} from "@mikro-orm/decorators/legacy";
import {EncryptedProperty} from "@nest-boot/database-crypt";
@Entity() class Item { @EncryptedProperty() count: number = 0; }`,
    `import {Entity} from "@mikro-orm/decorators/legacy";
type Opt<T> = T;
@Entity() class Item { value: Opt<string> | null = null; }`,
    `class Item { enabled = true; }`,
    `import { Entity } from "@mikro-orm/decorators/legacy";
type Other = Opt<string>;
@Entity() class Item {
  value!: OtherType;
  reset() { return Opt(); }
}`,
  ],
  invalid: [
    {
      code: `import { Entity } from "@mikro-orm/decorators/legacy";
import type { Opt } from "@mikro-orm/core";
@Entity() class Item { callback: Opt<() => string> | null = null; }`,
      output: `import { Entity } from "@mikro-orm/decorators/legacy";
import type { Opt } from "@mikro-orm/core";
@Entity() class Item { callback: (() => string) | null = null; }`,
      errors: [{ messageId: "redundantNullableOpt" }],
    },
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

    ...[
      ["true", "boolean"],
      ["1", "number"],
      ['"hello"', "string"],
    ].map(([value, type]) => {
      const code = `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity() class Item { @Property() value = ${value}; }`;
      return {
        code,
        output:
          'import { Opt } from "@mikro-orm/core";\n' +
          code.replace("value =", `value: Opt<${type}> =`),
        errors: [{ messageId: "useOptTypeForInitializedProperty" as const }],
      };
    }),
    {
      code: `import { Entity } from "@mikro-orm/decorators/legacy";
@Entity() class Item { enabled: Opt<boolean> = true; }`,
      output: `import { Opt } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
@Entity() class Item { enabled: Opt<boolean> = true; }`,
      errors: [{ messageId: "missingOptImport" }],
    },
    {
      code: `import type { Opt as Marker } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { EncryptedProperty as Secret } from "@nest-boot/database-crypt";
@Entity() class Item { @Secret() value: string = "initial"; }`,
      output: `import type { Opt as Marker } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { EncryptedProperty as Secret } from "@nest-boot/database-crypt";
@Entity() class Item { @Secret() value: Marker<string> = "initial"; }`,
      errors: [{ messageId: "useOptTypeForInitializedProperty" }],
    },
  ],
});
