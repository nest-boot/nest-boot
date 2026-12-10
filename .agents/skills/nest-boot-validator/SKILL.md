---
name: nest-boot-validator
description: Validate HTTP and GraphQL DTOs, inputs, args, and mapped types with Zod v4 and @nest-boot/validator in Nest Boot v8. Use when importing ValidatorModule, decorating DTO properties with @ZodField and @ZodObject, distinguishing .optional() / .nullable() / .nullish(), deriving partial/picked/omitted/intersected DTOs (ZodPartialType / ZodPickType / ZodOmitType / ZodIntersectionType) alongside @nest-boot/graphql, extracting schemas via toZodSchema for Mastra tools, or handling ZodValidationException errors.
---

# Nest Boot v8 Zod DTO Validation (`@nest-boot/validator`)

`@nest-boot/validator` (`^8.1.0`) provides decorator-driven Zod v4 (`^4.0.0`) validation for NestJS HTTP controllers, GraphQL inputs/args, and Mastra tool schemas—completely replacing `class-validator`, `class-transformer`, and Nest's `ValidationPipe`.

## Core Principles

1. **Register `ValidatorModule.forRoot()` at the application root.**
   Registering `ValidatorModule.forRoot()` (or `ValidatorModule.forRoot({ createValidationException })` / `forRootAsync(...)`) in `AppModule` registers the internal `ZodValidationPipe` globally via `APP_PIPE` inside a singleton core module (importing static `ValidatorModule` in feature modules never duplicates the pipe; never call `.forRoot()` / `.forRootAsync()` in feature modules). Note that `ZodValidationPipe` is internal and not publicly exported.

2. **Decorate every validated DTO field with `@ZodField`.**
   - Pass a Zod schema or lazy factory `@ZodField((z) => z.string().trim().min(1))` (lazy factories also support recursive DTOs via `@ZodField(() => toZodSchema(NodeInput).array())`).
   - Properties **without** `@ZodField` are omitted from the generated Zod object shape (stripped by default).
   - Parsed outputs come from `safeParseAsync(...)` as **plain objects** (not class instances), supporting async refinements, `.trim()`, `.transform()`, and coercions while preventing prototype pollution (`__proto__` is rejected/stripped across all modes).

3. **Match nullability semantics explicitly (`.optional()` vs `.nullable()` vs `.nullish()`).**
   - `.optional()`: property may be omitted (`undefined`), rejects explicit `null`.
   - `.nullable()`: property is required, accepts `null`.
   - `.nullish()`: property may be omitted (`undefined`) **or** passed as `null`—use `.nullish()` for nullable GraphQL `@Field(() => ..., { nullable: true })` inputs so clients can omit unchanged fields on patch updates or send `null` to clear a column.

4. **Pair `Zod*Type` mapped factories with `@nest-boot/graphql` mapped helpers.**
   When deriving GraphQL `@InputType()` or `@ArgsType()` classes, pass GraphQL's `PartialType`, `PickType`, `OmitType`, or `IntersectionType` as the trailing argument so both GraphQL schema metadata and Zod field definitions propagate together:

   ```ts
   @InputType({ description: "Input payload for updating an issue." })
   export class UpdateIssueInput extends ZodPartialType(
     CreateIssueInput,
     PartialType,
   ) {}
   ```

   Mapped types inherit `unknownKeys` policy (`"strip"` | `"strict"` | `"passthrough"`), **never** inherit `@ZodObject({ configure })` cross-field `.refine(...)` callbacks—re-apply `@ZodObject({ configure })` on derived classes when cross-field invariants still apply.

5. **Reuse DTO schemas via `toZodSchema(DtoClass)` and rely on sanitized error responses.**
   - Extract the compiled Zod schema from any decorated DTO using `toZodSchema(CreateIssueInput)` (for example `toZodSchema(CreateIssueInput).strict()` in `@nest-boot/mastra` agent tools) or `getZodSchema(MaybeDecoratedClass)`.
   - Validation failures throw `ZodValidationException` (HTTP `400` / GraphQL `BAD_USER_INPUT` via `GraphQLExceptionFilter`) returning `{ code, field, message }[]` under `validationErrors` without echoing rejected secret or PII values back to the client.

## References

- [Decorators, Mapped Types, Cross-Field Refinements & Tool Reuse](references/dto-patterns.md) — Complete examples for `@ZodField`, `@ZodObject`, `ZodPartialType`/`Pick`/`Omit`/`Intersection`, recursive inputs, `toZodSchema`, and error formatting.
