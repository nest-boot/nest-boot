---
name: nest-boot-validator
description: Validate HTTP and GraphQL DTOs, inputs, args, and mapped types with Zod v4 and @nest-boot/validator in Nest Boot v8. Use when importing ValidatorModule, decorating DTO properties with @ZodField and @ZodObject, distinguishing .optional() / .nullable() / .nullish(), deriving partial/picked/omitted/intersected DTOs (ZodPartialType / ZodPickType / ZodOmitType / ZodIntersectionType) alongside @nest-boot/graphql, extracting schemas via toZodSchema for Mastra tools, or handling ZodValidationException errors.
---

# Nest Boot DTO validation

## Parse at the boundary

`ValidatorModule.forRoot()` installs a global pipe. It runs `safeParseAsync` and returns plain data, so use the parsed values after coercions and transformations. Fields without `@ZodField` are stripped by default. Use a lazy factory for recursive schemas.

For patch inputs, decide what omission and explicit `null` mean. Use `.optional()` for omission, `.nullable()` for a required key that accepts null, and `.nullish()` when omission leaves the value unchanged and null clears it.

## Derive and reuse schemas

- Pass the matching GraphQL helper to Zod mapped types, e.g. `ZodPartialType(IssueCreateInput, PartialType)`. The derived class inherits the unknown-key policy. Reapply cross-field `@ZodObject({ configure })` rules explicitly. When only one date changes, check the final interval against stored data in the service.
- Reuse `toZodSchema(IssueCreateInput).strict()` for tool inputs. Use `getZodSchema` when the class may lack decorators.
- Validation errors expose `validationErrors` with code, field and message. REST defaults to HTTP 400 and GraphQL uses `BAD_USER_INPUT`. Keep rejected values out of custom error messages.

## References

- [Decorators, Mapped Types, Cross-Field Refinements & Tool Reuse](references/dto-patterns.md)
