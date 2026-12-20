import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-no-entity-construction.js";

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

tester.run("database-no-entity-construction", rule, {
  valid: [
    "class BaseEntity {} class Item extends BaseEntity {} new Item();",
    "class Input {} new Input();",
    `import { BaseEntity } from "@nest-boot/database";
     class Item extends BaseEntity { title!: string }
     declare function PickType<T, K extends keyof T>(source: new () => T, keys: K[]): new () => Pick<T, K>;
     class Input extends PickType(Item, ["title"]) {}
     new Input();`,
    `import { BaseEntity } from "@nest-boot/database";
     class Item extends BaseEntity {}
     function makeDto(_model: typeof Item) { return class Dto {} }
     new (makeDto(Item))();`,
    `import type { BaseEntity, EntityRepository } from "@nest-boot/database";
     declare const repo: EntityRepository<BaseEntity>;
     repo.create({}, { persist: false });`,
  ],
  invalid: [
    {
      code: `import { BaseEntity } from "@nest-boot/database";
        class Row extends BaseEntity {}
        const Alias = Row;
        new Alias();`,
      errors: [{ messageId: "construction" }],
    },
    {
      code: `import { BaseEntity as Row } from "@nest-boot/database";
        class Item extends Row {}
        new Item();`,
      errors: [{ messageId: "construction" }],
    },
    {
      code: `import { BaseEntity, mixinSoftDelete } from "@nest-boot/database";
        class Item extends mixinSoftDelete(BaseEntity) {}
        class Sale extends Item {}
        new Sale();`,
      errors: [{ messageId: "construction" }],
    },
  ],
});

// Consumers can include the preset in projects with untyped overrides.
new RuleTester().run(
  "database-no-entity-construction without type information",
  rule,
  {
    valid: ["class Item {} new Item();"],
    invalid: [],
  },
);
