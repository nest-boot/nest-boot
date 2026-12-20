import path from "node:path";

import tsParser from "@typescript-eslint/parser";
import { TSESLint } from "@typescript-eslint/utils";
import * as fc from "fast-check";

import plugin from "../../src/index.js";

it("converges on stable entity decorators, Opt wrappers and imports across fields", async () => {
  const linter = new TSESLint.Linter();
  const root = path.resolve(import.meta.dirname, "../..");
  const fix = (code: string) =>
    linter.verifyAndFix(
      code,
      [
        ...plugin.configs.recommended,
        {
          files: ["**/*.ts"],
          languageOptions: {
            parser: tsParser,
            parserOptions: {
              projectService: { allowDefaultProject: ["item.ts"] },
              tsconfigRootDir: root,
            },
          },
        },
      ],
      { filename: path.join(root, "item.ts") },
    );

  const field = fc.record({
    nullable: fc.boolean(),
    decorated: fc.boolean(),
    datetime: fc.boolean(),
  });
  await fc.assert(
    fc.property(fc.array(field, { minLength: 1, maxLength: 5 }), (fields) => {
      const properties = fields.map(({ nullable, decorated, datetime }, i) => {
        const type = datetime ? "Date" : "string";
        const initial = datetime ? ": Date = new Date()" : ' = "title"';
        return `${decorated ? "@Column() " : ""}value${i}${nullable ? `: Opt<${type}> | null = null` : initial};`;
      });
      const result =
        fix(`import { Entity, Property as Column } from "@mikro-orm/decorators/legacy";
@Entity() class Item {
  enabled = true;
  ${properties.join("\n  ")}
}`);
      expect(result.messages).toEqual([]);
      expect(result.output).toMatch(
        /@Column\(\{ type: t.boolean \}\)\s+enabled: Opt<boolean> = true/,
      );
      fields.forEach(({ nullable, datetime }, i) => {
        const type = datetime ? "Date" : "string";
        if (datetime) {
          expect(result.output.replaceAll(/\s+/g, " ")).toContain(
            `@Column({ type: t.datetime, length: 3${nullable ? ", nullable: true" : ""} }) value${i}:`,
          );
        }
        expect(result.output).toContain(
          nullable
            ? `value${i}: ${type} | null = null`
            : `value${i}: Opt<${type}> =`,
        );
      });
      expect(fix(result.output).fixed).toBe(false);
    }),
    { numRuns: 20 },
  );
});
