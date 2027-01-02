import path from "node:path";

import tsParser from "@typescript-eslint/parser";
import { TSESLint } from "@typescript-eslint/utils";
import * as fc from "fast-check";

import plugin from "../../src/index.js";

const linter = new TSESLint.Linter();
const root = path.resolve(import.meta.dirname, "../..");

/**
 * Runs ESLint `--fix` with the recommended Nest Boot preset against a virtual entity source file.
 * @param code - TypeScript source to verify and autofix.
 * @returns Fixed output and remaining lint messages.
 */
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

it("converges on stable entity decorators, Opt wrappers and imports across fields", async () => {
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

it("synchronizes @Embeddable, @Embedded, To-One relation nullability and scalar fields together", async () => {
  const embeddedField = fc.record({
    mode: fc.constantFrom("flat", "object", "array"),
    nullable: fc.boolean(),
    redundantOpt: fc.boolean(),
    untargeted: fc.boolean(),
  });
  await fc.assert(
    fc.property(
      fc.array(embeddedField, { minLength: 1, maxLength: 4 }),
      fc.boolean(),
      (embeddedFields, relationNullable) => {
        const declarations = embeddedFields.map(
          ({ mode, nullable, redundantOpt, untargeted }, i) => {
            const baseType = mode === "array" ? "Address[]" : "Address";
            const options: string[] = [];
            if (mode === "object") {
              options.push("object: true");
            }
            const decorator = untargeted
              ? options.length > 0
                ? `@Embedded({ ${options.join(", ")} })`
                : "@Embedded()"
              : options.length > 0
                ? `@Embedded(() => Address, { ${options.join(", ")} })`
                : "@Embedded(() => Address)";
            const annotation = nullable
              ? redundantOpt
                ? `: Opt<${baseType}> | null = null`
                : `?: ${baseType} | null`
              : mode === "array"
                ? `: Address[] = []`
                : `: Address`;
            return `${decorator}\n  embedded${i}${annotation};`;
          },
        );

        const result =
          fix(`import { BaseEntity, type Opt, type Ref } from "@mikro-orm/core";
import { Embeddable, Embedded, Entity, Formula, ManyToOne, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
@Embeddable()
class Address {
  city = "NYC";
}
@Entity()
class Customer extends BaseEntity {
  static readonly TABLE = "customers";
  #secret = 1;
  private localFlag = false;

  @PrimaryKey()
  id!: number;

  @Formula(() => "1")
  rank: number;

  @ManyToOne(() => Customer, { ref: true${relationNullable ? "" : ", nullable: true"} })
  manager${relationNullable ? ": Ref<Customer> | null = null" : ": Ref<Customer>"};

  ${declarations.join("\n  ")}

  email?: string;
}`);
        expect(result.messages).toEqual([]);
        expect(result.output).toMatch(
          /@Property\(\{ type: t\.string \}\)\s+city: Opt<string> = "NYC";/,
        );
        expect(result.output).toContain('static readonly TABLE = "customers";');
        expect(result.output).toContain("#secret = 1;");
        expect(result.output).toContain("private localFlag = false;");
        expect(result.output).toContain("@PrimaryKey({ type: t.integer })");
        expect(result.output).toMatch(
          /@Formula\(\(\) => "1"\)\s+rank!: number;/,
        );
        expect(result.output).toContain(
          relationNullable
            ? "@ManyToOne(() => Customer, { ref: true, nullable: true })\n  manager: Ref<Customer> | null = null;"
            : "@ManyToOne(() => Customer, { ref: true })\n  manager!: Ref<Customer>;",
        );
        expect(result.output).toContain(
          "@Property({ type: t.string, nullable: true })\n  email?: string;",
        );
        embeddedFields.forEach(({ mode, nullable, redundantOpt }, i) => {
          const baseType = mode === "array" ? "Address[]" : "Address";
          const expectedOptions: string[] = [];
          if (mode === "object") {
            expectedOptions.push("object: true");
          } else if (mode === "array") {
            expectedOptions.push("array: true");
          }
          if (nullable) {
            expectedOptions.push("nullable: true");
          }
          const expectedDecorator =
            expectedOptions.length > 0
              ? `@Embedded(() => Address, { ${expectedOptions.join(", ")} })`
              : "@Embedded(() => Address)";
          expect(result.output).toContain(
            `${expectedDecorator}\n  embedded${i}`,
          );
          if (nullable && redundantOpt) {
            expect(result.output).toContain(
              `embedded${i}: ${baseType} | null = null;`,
            );
          } else if (!nullable && mode === "array") {
            expect(result.output).toContain(
              `embedded${i}: Opt<Address[]> = [];`,
            );
          } else if (!nullable) {
            expect(result.output).toContain(`embedded${i}!: Address;`);
          }
        });
        expect(fix(result.output).fixed).toBe(false);
      },
    ),
    { numRuns: 20 },
  );
});
