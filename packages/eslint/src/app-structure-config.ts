import type { Linter } from "eslint";
import checkFile from "eslint-plugin-check-file";

import { appStructure } from "./app-structure/index.js";
import {
  directConnectionQuery,
  dynamicEntryDatabaseImport,
  dynamicSupportDatabaseImport,
  supportRestrictedDatabaseImportsRule,
} from "./structure/persistence-imports.js";
import {
  entryDirectories,
  entryFiles,
  mastraDirectories,
  mastraFiles,
  queueDirectories,
} from "./structure/role-directories.js";

const appFiles = ["src/app/**/*.ts"];
const testFiles = ["**/*.spec.ts", "**/*.spec-d.ts"];
const segment = "+([^.])";
const models = "{entities,embeddables,dtos}/**";
const connectionFiles = "**/*.connection-definition.ts";
const pureSupportFiles = "**/*.{util,enum,schema,interface,type}.ts";
const nonEnumPureSupportFiles = "**/*.{util,schema,interface,type}.ts";
const enumFiles = "**/*.enum.ts";
const repositoryFiles = "**/*.repository.ts";
const serviceFiles = "**/*.service.ts";
const subscriberFiles = "**/*.subscriber.ts";

// Each role directory accepts its implementation and colocated spec files.
const roleSuffixes = {
  ...Object.fromEntries(
    Object.entries({
      ...entryDirectories,
      ...mastraDirectories,
      ...queueDirectories,
    }).map(([role, directory]) => [directory, role]),
  ),
  repositories: "repository",
  services: "service",
  subscribers: "subscriber",
  embeddables: "embeddable",
  entities: "entity",
  enums: "enum",
  schemas: "schema",
  utils: "util",
  dtos: "{args,connection,dto,input,object}",
  connections: "connection-definition",
};
const roleEntries = Object.entries(roleSuffixes);
const obsoleteCommonImport = {
  selector: '[source.value="@/common"]',
  message:
    "Import the defining file directly under @/app/common/<role>/<file>.js instead of @/common.",
};
const misplacedEnum = {
  selector: "TSEnumDeclaration",
  message:
    "Declare the enum in enums/<name>.enum.ts instead of inlining it in another role file.",
};
const structure: Linter.Config[] = [
  {
    name: "@nest-boot/eslint/app/module-definition",
    files: ["src/**/*.ts"],
    ignores: testFiles,
    plugins: { "app-structure": appStructure },
    rules: { "app-structure/module-definition": "error" },
  },
  {
    name: "@nest-boot/eslint/app/logger-imports",
    files: ["src/**/*.ts"],
    ignores: testFiles,
    rules: { "nest-boot/logger-no-direct-nestjs-import": "error" },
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
          roleEntries.flatMap(([directory, suffix]) => [
            [`*.${suffix}.ts`, `**/src/app/*/${directory}/`],
            [
              `${segment}.${suffix}{,.${segment}}.{spec,spec-d}.ts`,
              `**/src/app/*/${directory}/`,
            ],
          ]),
        ),
      ],
      "check-file/filename-naming-convention": [
        "error",
        Object.fromEntries(
          roleEntries.flatMap(([directory, suffix]) => [
            [
              `**/src/app/*/${directory}/!(*.spec|*.spec-d).ts`,
              `${segment}.${suffix}`,
            ],
            [
              `**/src/app/*/${directory}/*.spec.ts`,
              `${segment}.${suffix}{,.${segment}}.spec`,
            ],
            [
              `**/src/app/*/${directory}/*.spec-d.ts`,
              `${segment}.${suffix}{,.${segment}}.spec-d`,
            ],
          ]),
        ),
      ],
      "check-file/no-index": "error",
      "app-structure/dependencies": [
        "error",
        {
          default: "disallow",
          checkInternals: true,
          message:
            "Use @/app/<domain>/<role>/<file>.js for cross-domain imports, or a relative path within the same domain.",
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
              message:
                "Use a relative import (./ or ../) within the same domain module instead of @/app/...",
            },
            {
              from: { element: { fileInternalPath: entryFiles } },
              disallow: {
                to: {
                  element: {
                    fileInternalPath: [repositoryFiles, subscriberFiles],
                  },
                },
              },
              message:
                "Access the database through a service. Do not import a repository or subscriber directly in an entry class.",
            },
            {
              from: { element: { fileInternalPath: mastraFiles } },
              disallow: {
                to: {
                  element: {
                    fileInternalPath: [
                      repositoryFiles,
                      subscriberFiles,
                      entryFiles,
                    ],
                  },
                },
              },
              message:
                "Delegate persistence to a domain service; a Mastra provider cannot import a repository, subscriber, or application entry.",
            },
            {
              from: { element: { fileInternalPath: serviceFiles } },
              disallow: {
                to: {
                  element: {
                    fileInternalPath: [subscriberFiles, entryFiles],
                  },
                },
              },
              message:
                "A service cannot import a subscriber, controller, resolver, processor, command, or scheduler; move shared domain logic into a service.",
            },
            {
              from: { element: { fileInternalPath: subscriberFiles } },
              disallow: {
                to: {
                  element: {
                    fileInternalPath: [mastraFiles, entryFiles],
                  },
                },
              },
              message:
                "A subscriber cannot import a Mastra provider or application entry; keep domain logic in services and persistence hooks in subscribers.",
            },
            {
              from: { element: { fileInternalPath: repositoryFiles } },
              disallow: {
                to: {
                  element: {
                    fileInternalPath: [
                      serviceFiles,
                      subscriberFiles,
                      mastraFiles,
                      entryFiles,
                    ],
                  },
                },
              },
              message:
                "A repository cannot import a service, subscriber, Mastra provider, or application entry; keep orchestration in services and persistence queries in repositories.",
            },
            {
              // Entities and DTOs may share models, pure utilities, and types across domains.
              from: {
                element: { fileInternalPath: models },
              },
              disallow: {
                to: {
                  element: {
                    fileInternalPath: [
                      repositoryFiles,
                      serviceFiles,
                      subscriberFiles,
                      mastraFiles,
                      entryFiles,
                    ],
                  },
                },
              },
              message:
                "An entity or DTO cannot import a repository, service, subscriber, Mastra provider, or application entry.",
            },
            {
              from: {
                element: {
                  fileInternalPath: [connectionFiles, pureSupportFiles],
                },
              },
              disallow: {
                to: {
                  element: {
                    fileInternalPath: [
                      repositoryFiles,
                      serviceFiles,
                      subscriberFiles,
                      mastraFiles,
                      entryFiles,
                    ],
                  },
                },
              },
              message:
                "Keep files in connections/, utils/, enums/, schemas/, interfaces/, and types/ pure; move persistence queries to a custom EntityRepository and orchestration to a domain service.",
            },
          ],
        },
      ],
    },
  },
  {
    name: "@nest-boot/eslint/app/enums",
    files: appFiles,
    ignores: [enumFiles, ...testFiles],
    rules: {
      "no-restricted-syntax": ["error", obsoleteCommonImport, misplacedEnum],
    },
  },
  {
    name: "@nest-boot/eslint/app/entry-database-imports",
    files: [`src/app/${entryFiles}`, `src/app/${mastraFiles}`],
    rules: {
      "no-restricted-syntax": [
        "error",
        obsoleteCommonImport,
        misplacedEnum,
        directConnectionQuery,
        dynamicEntryDatabaseImport,
      ],
    },
  },
  {
    name: "@nest-boot/eslint/app/support-database-imports",
    files: [`src/app/${nonEnumPureSupportFiles}`],
    rules: {
      "no-restricted-syntax": [
        "error",
        obsoleteCommonImport,
        misplacedEnum,
        directConnectionQuery,
        dynamicSupportDatabaseImport,
      ],
      "no-restricted-imports": supportRestrictedDatabaseImportsRule,
    },
  },
  {
    name: "@nest-boot/eslint/app/enum-database-imports",
    files: [`src/app/${enumFiles}`],
    rules: {
      "no-restricted-syntax": [
        "error",
        obsoleteCommonImport,
        directConnectionQuery,
        dynamicSupportDatabaseImport,
      ],
      "no-restricted-imports": supportRestrictedDatabaseImportsRule,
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
    name: "@nest-boot/eslint/app/root-module-registration",
    files: ["src/app/app.module.ts"],
    plugins: { "app-structure": appStructure },
    rules: {
      "app-structure/module-registration": "error",
    },
  },
  {
    name: "@nest-boot/eslint/app/feature-module-registration",
    files: ["src/**/*.ts"],
    ignores: ["src/app/app.module.ts", ...testFiles],
    plugins: { "app-structure": appStructure },
    rules: {
      "app-structure/module-registration": ["error", "feature"],
    },
  },
  {
    name: "@nest-boot/eslint/app/domain-module-exports",
    files: ["src/app/*/*.module.ts"],
    plugins: { "app-structure": appStructure },
    rules: {
      "app-structure/no-database-module-reexport": "error",
    },
  },
  {
    name: "@nest-boot/eslint/app/implementation-declarations",
    files: appFiles,
    ignores: testFiles,
    rules: {
      "max-classes-per-file": ["error", 1],
      "app-structure/class-definition": "error",
    },
  },
  {
    name: "@nest-boot/eslint/app/reexported-dependencies",
    files: [
      `src/app/${serviceFiles}`,
      `src/app/${subscriberFiles}`,
      `src/app/${repositoryFiles}`,
      `src/app/*/${models}/*.ts`,
      `src/app/${connectionFiles}`,
      `src/app/${pureSupportFiles}`,
    ],
    ignores: testFiles,
    rules: { "app-structure/reexported-dependencies": "error" },
  },
  {
    name: "@nest-boot/eslint/app/no-database-tests",
    files: [
      "src/database/**/*.{spec,spec-d,test,test-d,type-test,e2e-spec}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
    ],
    rules: {
      "nest-boot/test-layout": "off",
      "no-restricted-syntax": [
        "error",
        {
          selector: "Program",
          message:
            "Tests in src/database/ are disallowed; test database behavior through domain services or test/e2e/ instead.",
        },
      ],
    },
  },
];

export default structure;
