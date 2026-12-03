import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-no-redundant-module-import.js";

const bindings =
  'import { Module } from "@nestjs/common"; import { DatabaseModule as DB } from "@nest-boot/database"; class Other {} ';
const moduleWith = (metadata: string) =>
  bindings + "@Module({" + metadata + "}) class Feature {}";
const databaseRoot = path.resolve(import.meta.dirname, "../../../database");
const both = "imports: [DB, DB.forFeature({})]";
const errors = [{ messageId: "redundant" as const }];

new RuleTester({
  languageOptions: { parserOptions: { tsconfigRootDir: databaseRoot } },
}).run("database-no-redundant-module-import", rule, {
  valid: [
    "@Module({imports: [DatabaseModule, DatabaseModule.forFeature({})]}) class Feature {}",
    moduleWith("imports: [DB]"),
    moduleWith("imports: [DB.forFeature({}), DB.forFeatureAsync({})]"),
    moduleWith("imports: [DB, DB.forRoot({}), DB.forRootAsync({})]"),
    moduleWith("imports: [DB, Other.forFeature({})]"),
    moduleWith("providers: [DB, DB.forFeature({})]"),
    moduleWith(both + ", exports: [DB]"),
    moduleWith(both + ", exports: [infra.db]").replace(
      "@Module",
      "const infra = { db: DB }; @Module",
    ),
    moduleWith(both + ", exports: [exported]").replace(
      "@Module",
      "let exported = DB; @Module",
    ),
    moduleWith(both + ", exports: [exported]").replace(
      "@Module(",
      "const exported = DB; @Module(",
    ),
    moduleWith(both + ", exports: [enabled ? DB : Other]"),
    moduleWith(both + ", exports: sharedExports"),
    moduleWith(both + ", exports: [...sharedExports]"),
    moduleWith(both + ", ...metadata"),
    moduleWith(both + ", [key]: value"),
    moduleWith(both).replace("@nestjs/common", "other"),
    moduleWith(both).replace("@nest-boot/database", "other"),
    bindings +
      "function build(DB: any) { @Module({" +
      both +
      "}) class Feature {} }",
    bindings + "configure({" + both + "})",
  ],
  invalid: [
    {
      code: moduleWith(both),
      output: moduleWith("imports: [DB.forFeature({})]"),
      errors,
    },
    {
      code: moduleWith("imports: [DB.forFeatureAsync({}), DB]"),
      output: moduleWith("imports: [DB.forFeatureAsync({})]"),
      errors,
    },
    {
      code: moduleWith(
        "imports: [Other, DB, DB.forFeature({}),], exports: [Other]",
      ),
      output: moduleWith(
        "imports: [Other, DB.forFeature({}),], exports: [Other]",
      ),
      errors,
    },
    {
      code: moduleWith("imports: [DB.forFeature({}), DB,]"),
      output: moduleWith("imports: [DB.forFeature({}),]"),
      errors,
    },
    {
      code: moduleWith("imports: [DB /* keep comment */, DB.forFeature({})]"),
      output: null,
      errors,
    },
    {
      code: moduleWith("imports: [(DB), DB.forFeature({})]"),
      output: null,
      errors,
    },
    {
      code: 'import * as nest from "@nestjs/common"; import * as db from "@nest-boot/database"; @nest.Module({ imports: [db.DatabaseModule.forFeature({}), db.DatabaseModule] }) class Feature {}',
      output:
        'import * as nest from "@nestjs/common"; import * as db from "@nest-boot/database"; @nest.Module({ imports: [db.DatabaseModule.forFeature({})] }) class Feature {}',
      errors,
    },
  ],
});
