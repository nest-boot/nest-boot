import type { ESLint, Linter } from "eslint";
import checkFile from "eslint-plugin-check-file";

import { configurableModule } from "./library-structure/configurable-module.js";
import { libraryDeclarations } from "./library-structure/declarations.js";
import { moduleDefinitionSibling } from "./library-structure/module-definition-sibling.js";
import { createLayerDependencyRule } from "./structure/layer-dependencies.js";
import {
  entryDirectories,
  mastraDirectories,
  queueDirectories,
} from "./structure/role-directories.js";
import { sharedStructureRules } from "./structure/shared-rules.js";

const directories = {
  ...entryDirectories,
  ...mastraDirectories,
  ...queueDirectories,
  service: "services",
  repository: "repositories",
  embeddable: "embeddables",
  entity: "entities",
  enum: "enums",
  util: "utils",
  decorator: "decorators",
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
  ...Object.fromEntries(
    Object.entries({
      ...entryDirectories,
      ...mastraDirectories,
      ...queueDirectories,
    }).map(([role, directory]) => [directory, role]),
  ),
  services: "service",
  repositories: "repository",
  embeddables: "embeddable",
  entities: "{entity,entity-schema}",
  connections: "connection-definition",
  utils: "util",
  decorators: "decorator",
  factories: "factory",
  dtos: "{args,connection,dto,input,object}",
  enums: "enum",
  inputs: "input",
  interfaces: "interface",
  objects: "object",
  schemas: "schema",
  types: "type",
};

const segment = "+([^.])";

const structure: Linter.Config[] = [
  {
    name: "@nest-boot/eslint/library/file-layout",
    files: ["src/**/*.ts"],
    ignores: [`**/index.${segment}.{spec,spec-d}.ts`],
    plugins: { "check-file": checkFile },
    rules: {
      "check-file/folder-match-with-fex": [
        "error",
        Object.fromEntries(
          Object.entries(directories).flatMap(([suffix, directory]) => [
            [`*.${suffix}.ts`, `**/src/**/${directory}/`],
            [
              `${segment}.${suffix}{,.${segment}}.{spec,spec-d}.ts`,
              `**/src/**/${directory}/`,
            ],
          ]),
        ),
      ],
    },
  },
  {
    name: "@nest-boot/eslint/library/module-location",
    files: [
      "src/*/**/*.{module,module-definition}.ts",
      `src/*/**/${segment}.{module,module-definition}{,.${segment}}.{spec,spec-d}.ts`,
    ],
    ignores: ["**/index.{module,module-definition}.{spec,spec-d}.ts"],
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
    ignores: [
      "**/index.ts",
      `**/index{,.${segment}}.{spec,spec-d}.ts`,
      "**/*.d.ts",
    ],
    rules: {
      "check-file/filename-naming-convention": [
        "error",
        Object.fromEntries(
          Object.entries(modelDirectories).flatMap(([directory, role]) => [
            [
              `**/src/**/${directory}/!(*.spec|*.spec-d).ts`,
              `${segment}.${role}`,
            ],
            [
              `**/src/**/${directory}/*.spec.ts`,
              `${segment}.${role}{,.${segment}}.spec`,
            ],
            [
              `**/src/**/${directory}/*.spec-d.ts`,
              `${segment}.${role}{,.${segment}}.spec-d`,
            ],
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
          ...sharedStructureRules,
          declarations: libraryDeclarations,
          "layer-dependencies": createLayerDependencyRule("library"),

          "configurable-module": configurableModule,
          "module-definition-sibling": moduleDefinitionSibling,
        } as unknown as NonNullable<ESLint.Plugin["rules"]>,
      },
    },
    rules: {
      "library-structure/declarations": "error",
    },
  },
  {
    files: [
      "src/**/*.{repository,service,entity,entity-schema,embeddable,dto,input,object,connection,args,connection-definition,enum,schema}.ts",
    ],
    rules: { "library-structure/layer-dependencies": "error" },
  },
];

export default structure;
