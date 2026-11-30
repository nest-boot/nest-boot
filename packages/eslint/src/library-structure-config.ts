import type { ESLint, Linter } from "eslint";
import checkFile from "eslint-plugin-check-file";

import { configurableModule } from "./library-structure/configurable-module.js";
import { libraryDeclarations } from "./library-structure/declarations.js";
import { moduleDefinitionSibling } from "./library-structure/module-definition-sibling.js";
import {
  entryDirectories,
  mastraDirectories,
} from "./structure/role-directories.js";

const directories = {
  ...entryDirectories,
  ...mastraDirectories,
  service: "services",
  entity: "entities",
  enum: "enums",
  util: "utils",
  type: "types",
  interface: "interfaces",
  dto: "dtos",
  connection: "dtos",
  "connection-definition": "connections",
  args: "dtos",
  input: "{dtos,inputs}",
  object: "{dtos,objects}",
  schema: "schemas",
};

const modelDirectories = {
  dtos: "{args,connection,dto,input,object}",
  enums: "enum",
  inputs: "input",
  interfaces: "interface",
  objects: "object",
  schemas: "schema",
  types: "type",
};

const structure: Linter.Config[] = [
  {
    name: "@nest-boot/eslint/library/file-layout",
    files: ["src/**/*.ts"],
    plugins: { "check-file": checkFile },
    rules: {
      "check-file/folder-match-with-fex": [
        "error",
        Object.fromEntries(
          Object.entries(directories).map(([suffix, directory]) => [
            `*.${suffix}{,.spec,.spec-d}.ts`,
            `**/src/**/${directory}/`,
          ]),
        ),
      ],
    },
  },
  {
    name: "@nest-boot/eslint/library/module-location",
    files: ["src/*/**/*.{module,module-definition}{,.spec,.spec-d}.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Program",
          message:
            "Place library modules, module definitions and their colocated tests directly in src/.",
        },
      ],
    },
  },
  {
    name: "@nest-boot/eslint/library/configurable-module",
    files: ["src/*.{module,module-definition}.ts"],
    rules: { "library-structure/configurable-module": "error" },
  },
  {
    name: "@nest-boot/eslint/library/module-definition",
    files: ["src/*.module-definition.ts"],
    rules: { "library-structure/module-definition-sibling": "error" },
  },
  {
    name: "@nest-boot/eslint/library/model-filenames",
    files: ["src/**/*.ts"],
    ignores: ["**/index.ts", "**/index.spec.ts", "**/*.d.ts"],
    rules: {
      "check-file/filename-naming-convention": [
        "error",
        Object.fromEntries(
          Object.entries(modelDirectories).flatMap(([directory, role]) => [
            [`**/src/**/${directory}/!(*.spec|*.spec-d).ts`, `*.${role}`],
            [`**/src/**/${directory}/*.spec.ts`, `*.${role}.spec`],
            [`**/src/**/${directory}/*.spec-d.ts`, `*.${role}.spec-d`],
          ]),
        ),
      ],
    },
  },
  {
    name: "@nest-boot/eslint/library/declarations",
    files: ["src/**/*.ts"],
    ignores: ["**/*.spec.ts", "**/*.spec-d.ts", "**/*.d.ts"],
    plugins: {
      "library-structure": {
        rules: {
          declarations: libraryDeclarations,
          "configurable-module": configurableModule,
          "module-definition-sibling": moduleDefinitionSibling,
        } as unknown as NonNullable<ESLint.Plugin["rules"]>,
      },
    },
    rules: { "library-structure/declarations": "error" },
  },
];

export default structure;
