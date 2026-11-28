import type { Linter } from "eslint";
import checkFile from "eslint-plugin-check-file";

import { appStructure } from "./app-structure/index.js";
import {
  entryDirectories,
  entryFiles,
  mastraDirectories,
} from "./app-structure/role-directories.js";

const appFiles = ["src/app/**/*.ts"];
const models = "{entities,dtos}/**";
const serviceFiles = "**/*.service.ts";

// Each role directory accepts its implementation and colocated spec files.
const roleSuffixes = {
  ...Object.fromEntries(
    Object.entries({ ...entryDirectories, ...mastraDirectories }).map(
      ([role, directory]) => [directory, role],
    ),
  ),
  services: "service",
  entities: "entity",
  enums: "enum",
  utils: "util",
  dtos: "{args,connection,dto,input,object}",
  connections: "connection-definition",
};
const roleEntries = Object.entries(roleSuffixes);
const obsoleteCommonImport = {
  selector: '[source.value="@/common"]',
  message: "Import the defining file under @/app/common/.",
};
const misplacedEnum = {
  selector: "TSEnumDeclaration",
  message: "Declare the enum in enums/<name>.enum.ts.",
};
const toOneDecoratorName = "/^(?:ManyToOne|OneToOne)$/";
const toOneDecorator = `Decorator > CallExpression:matches([callee.name=${toOneDecoratorName}], [callee.property.name=${toOneDecoratorName}])`;
const refOption =
  'ObjectExpression > Property:matches([key.name="ref"], [key.value="ref"])[value.value=true]';
const mapToPkOption =
  'ObjectExpression > Property:matches([key.name="mapToPk"], [key.value="mapToPk"]):not([value.value=false])';
const toOneRelationOptions = {
  selector: `${toOneDecorator}:matches(:not(:has(CallExpression > ${refOption})), :has(CallExpression > ${mapToPkOption}))`,
  message: "Declare to-one entity relations with ref: true.",
};
const toOneRelationType = {
  selector: `PropertyDefinition:has(${toOneDecorator}):not(:has(TSTypeAnnotation TSTypeReference:matches([typeName.name="Ref"], [typeName.right.name="Ref"])))`,
  message: "Type a to-one entity relation as Ref<T>.",
};
// Dynamic imports expose the whole module rather than individual import names.
const databaseSource = String.raw`/^(?:@mikro-orm\u002F.+|@nest-boot\u002F(?:database|graphql-connection))$/`;
const dynamicDatabaseImport = {
  selector: `ImportExpression:matches([source.value=${databaseSource}], [source.expressions.length=0][source.quasis.0.value.cooked=${databaseSource}])`,
  message: "Access the database through a service.",
};

const structure: Linter.Config[] = [
  {
    name: "@nest-boot/eslint/app/module-definition",
    files: ["src/**/*.ts"],
    plugins: { "app-structure": appStructure },
    rules: { "app-structure/module-definition": "error" },
  },
  {
    name: "@nest-boot/eslint/app/file-layout-and-dependencies",
    files: appFiles,
    plugins: {
      "app-structure": appStructure,
      "check-file": checkFile,
    },
    settings: {
      "boundaries/elements": [
        {
          type: "app-module",
          pattern: "src/app/*",
          capture: ["domain"],
          partialMatch: false,
        },
      ],
      "boundaries/files": [
        { category: "composition", pattern: "src/app/app.module.ts" },
      ],
    },
    rules: {
      "no-restricted-syntax": ["error", obsoleteCommonImport],
      "check-file/folder-match-with-fex": [
        "error",
        Object.fromEntries(
          roleEntries.map(([directory, suffix]) => [
            `*.${suffix}{,.spec}.ts`,
            `**/src/app/*/${directory}/`,
          ]),
        ),
      ],
      "check-file/filename-naming-convention": [
        "error",
        Object.fromEntries(
          roleEntries.flatMap(([directory, suffix]) => [
            [`**/src/app/*/${directory}/!(*.spec).ts`, `*.${suffix}`],
            [`**/src/app/*/${directory}/*.spec.ts`, `*.${suffix}.spec`],
          ]),
        ),
      ],
      "check-file/no-index": "error",
      "check-file/filename-blocklist": [
        "error",
        { "**/*.inputs.ts": "*.input.ts" },
      ],
      "app-structure/dependencies": [
        "error",
        {
          default: "disallow",
          checkInternals: true,
          message: "Use @/app/<domain>/.../<file>.js for cross-module imports.",
          policies: [
            {
              allow: [
                {
                  dependency: {
                    relationship: { to: "internal" },
                    source: ["[.]/**", "../**"],
                  },
                },
                {
                  dependency: {
                    source: "@/app/{{ to.element.captured.domain }}/**/*.js",
                  },
                  to: {
                    element: {
                      type: "app-module",
                    },
                  },
                },
              ],
            },
            {
              disallow: {
                dependency: {
                  relationship: { to: "internal" },
                  source: "@/app/**",
                },
              },
              message: "Use a relative import within the same app module.",
            },
            {
              from: { element: { fileInternalPath: serviceFiles } },
              disallow: {
                to: {
                  element: {
                    fileInternalPath: entryFiles,
                  },
                },
              },
              message:
                "A service cannot import a controller, resolver, processor, command or scheduler.",
            },
            {
              // Entities and DTOs may share models and types across domains.
              from: { element: { fileInternalPath: models } },
              disallow: {
                to: {
                  element: {
                    fileInternalPath: [serviceFiles, entryFiles],
                  },
                },
              },
              message:
                "An entity or DTO cannot import a service or an application entry.",
            },
          ],
        },
      ],
    },
  },
  {
    name: "@nest-boot/eslint/app/runtime-imports",
    files: appFiles,
    ignores: ["**/*.spec.ts"],
    settings: {
      "import-x/extensions": [".ts", ".js", ".mjs", ".cjs"],
    },
    // A pair of domains may reference each other without forming a file cycle.
    rules: { "app-structure/no-runtime-cycle": "error" },
  },
  {
    name: "@nest-boot/eslint/app/enums",
    files: appFiles,
    ignores: ["**/*.enum.ts", "**/*.spec.ts"],
    rules: {
      "no-restricted-syntax": ["error", obsoleteCommonImport, misplacedEnum],
    },
  },
  {
    name: "@nest-boot/eslint/app/entity-references",
    files: ["src/app/**/*.entity.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        obsoleteCommonImport,
        misplacedEnum,
        toOneRelationOptions,
        toOneRelationType,
      ],
    },
  },
  {
    name: "@nest-boot/eslint/app/entry-database-imports",
    files: [`src/app/${entryFiles}`],
    rules: {
      "no-restricted-syntax": [
        "error",
        obsoleteCommonImport,
        misplacedEnum,
        dynamicDatabaseImport,
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@nest-boot/graphql-connection",
              importNames: ["ConnectionManager"],
              message: "Run connection queries in a service.",
            },
          ],
          // Entry points can still use ORM query types in their input and output signatures.
          patterns: [
            {
              group: ["@mikro-orm/*", "@nest-boot/database"],
              importNamePattern:
                "^(?:[A-Za-z]*(?:EntityManager|EntityRepository|MikroORM)|Inject(?:EntityManager|Repository|MikroORMs?)|get(?:EntityManager|Repository|MikroORM)Token)$",
              message: "Access the database through a service.",
            },
          ],
        },
      ],
    },
  },
  {
    name: "@nest-boot/eslint/app/module-filenames",
    files: ["src/**/*.module.ts"],
    plugins: { "check-file": checkFile },
    ignores: ["src/app/app.module.ts"],
    rules: {
      "check-file/folder-match-with-fex": [
        "error",
        { "*.module.ts": "**/src/app/*/" },
      ],
      "check-file/filename-naming-convention": [
        "error",
        { "**/src/app/*/*.module.ts": "<1>" },
        { ignoreMiddleExtensions: true },
      ],
      // ignoreMiddleExtensions strips every suffix, including accidental ones.
      "check-file/filename-blocklist": [
        "error",
        { "**/*.*.module.ts": "*.module.ts" },
      ],
    },
  },
  {
    name: "@nest-boot/eslint/app/dynamic-module-registration",
    files: ["src/app/common/modules/*.module.ts"],
    rules: {
      "check-file/folder-match-with-fex": "off",
      "check-file/filename-naming-convention": "off",
      "app-structure/module-definition": ["error", "registration"],
    },
  },
  {
    name: "@nest-boot/eslint/app/implementation-declarations",
    files: appFiles,
    ignores: ["**/*.spec.ts"],
    rules: {
      "max-classes-per-file": ["error", 1],
      "app-structure/class-definition": "error",
    },
  },
  {
    name: "@nest-boot/eslint/app/reexported-dependencies",
    files: [`src/app/${serviceFiles}`, `src/app/*/${models}/*.ts`],
    rules: { "app-structure/reexported-dependencies": "error" },
  },
];

export default structure;
