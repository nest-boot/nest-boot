# @nest-boot/command

## 8.2.0

### Minor Changes

- 3f52d8a: Add the `@/*` path alias (`${configDir}/src/*`) to `@nest-boot/tsconfig/app.json`, resolve configured TypeScript `paths` aliases during `nb` source execution in `@nest-boot/command`, and preserve reflected `@Field()` complexity defaults when merged with untyped `@ResolveField()` handlers in `@nestjs/graphql` 14.2+.

### Patch Changes

- f47d828: Reorganize internal implementations and type declarations under their library role directories while preserving the package entry points.
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- 495015d: Merge `RequestContext.child()` into `RequestContext.run(callback, contextOrOptions?)` with tri-state `parent` semantics (`undefined` inherits the active context, `null` detaches into a root context, and a `RequestContext` instance sets a custom parent), replace `dependencyResolver` with `moduleRef?: ModuleRef` (preferring local `moduleRef` before falling back to parents), remove the unused `CreateRequestContext` decorator and `MethodArgs` type, roll back `registerMiddleware()` on circular dependencies, and migrate all internal callers, tests, and bilingual docs.
- Updated dependencies [f47d828]
- Updated dependencies [6c8703e]
- Updated dependencies [90b8a84]
- Updated dependencies [495015d]
- Updated dependencies [a246b76]
  - @nest-boot/request-context@8.1.0

## 8.1.0

### Minor Changes

- 783c5cd: Use space-separated paths for all built-in CLI commands. Run database commands
  as `nb database create`, `nb database migration create`,
  `nb database schema update`, or `nb database seeder run`, and start queue
  consumers with `nb queue start`. Update existing scripts to separate command
  words with spaces; colon-separated command paths are no longer registered.
  
  Entering a valid command prefix, such as `nb database` or
  `nb database migration`, now lists matching subcommands and exits successfully
  without executing any of them. Existing complete command paths retain priority.
