# Decorators, Mapped Types, Cross-Field Refinements & Tool Reuse

## 1. Standard & Cross-Field Validated Inputs

Use `@ZodObject({ unknownKeys?, configure? })` when enforcing unknown-key rejection (`"strict"`) or cross-field refinements:

```ts
import { Field, ID, InputType } from "@nest-boot/graphql";
import { ZodField, ZodObject } from "@nest-boot/validator";

@InputType({ description: "Input payload for repositioning an issue." })
@ZodObject({
  unknownKeys: "strict",
  configure: (schema) =>
    schema.refine(
      (data) =>
        (data.beforeId != null) !== (data.afterId != null) &&
        data.beforeId !== data.afterId,
      {
        message: "Provide exactly one of beforeId or afterId",
        path: ["beforeId"],
      },
    ),
})
export class MoveIssueInput {
  @Field(() => ID, {
    nullable: true,
    description: "ID of the issue to place this issue before.",
  })
  @ZodField((z) => z.uuid().nullish())
  beforeId?: string | null;

  @Field(() => ID, {
    nullable: true,
    description: "ID of the issue to place this issue after.",
  })
  @ZodField((z) => z.uuid().nullish())
  afterId?: string | null;
}
```

## 2. Mapped DTO Factories (`Partial`, `Pick`, `Omit`, `Intersection`)

Always supply the corresponding `@nest-boot/graphql` mapped-type factory when the derived DTO is a GraphQL `@InputType()` or `@ArgsType()` (omit the trailing argument for HTTP-only REST DTOs):

```ts
import {
  InputType,
  IntersectionType,
  OmitType,
  PartialType,
  PickType,
} from "@nest-boot/graphql";
import {
  ZodIntersectionType,
  ZodOmitType,
  ZodPartialType,
  ZodPickType,
} from "@nest-boot/validator";

@InputType({ description: "Partial input payload for updating a project." })
export class UpdateProjectInput extends ZodPartialType(
  CreateProjectInput,
  PartialType,
) {}

@InputType({ description: "Title and description subset of project input." })
export class ProjectTitleInput extends ZodPickType(
  CreateProjectInput,
  ["name", "description"] as const,
  PickType,
) {}

@InputType({ description: "Project duplication payload omitting slug." })
export class DuplicateProjectInput extends ZodOmitType(
  CreateProjectInput,
  ["slug"] as const,
  OmitType,
) {}

@InputType({
  description: "Combined project title and schedule creation input.",
})
export class CreateScopedProjectInput extends ZodIntersectionType(
  ProjectTitleInput,
  ProjectScheduleInput,
  IntersectionType,
) {}
```

Remember: `ZodPartialType`, `ZodPickType`, `ZodOmitType`, and `ZodIntersectionType` intentionally drop parent `@ZodObject({ configure })` refinements because partial/omitted shapes frequently invalidate parent multi-field assumptions. Re-declare `@ZodObject({ configure })` on the derived class when needed.

## 3. Sharing DTO Schemas with Mastra Agent Tools (`toZodSchema`)

Avoid duplicating field constraints between GraphQL mutations and AI agent tools—derive the tool `inputSchema` directly from the DTO class:

```ts
import { toZodSchema } from "@nest-boot/validator";
import { z } from "zod";

import { UpdateIssueInput } from "@/app/issue/dtos/update-issue.input.js";

const updateIssueToolInputSchema = z.strictObject({
  id: z.uuid(),
  input: toZodSchema(UpdateIssueInput).strict(),
});
```

## 4. Error Contract (`ZodValidationException`)

- **HTTP REST**: Returns status `400` with `{ statusCode: 400, message: "Validation failed", error: "Bad Request", validationErrors: [{ code, field, message }] }`.
- **GraphQL**: `GraphQLExceptionFilter` converts `ZodValidationException` into a `GraphQLError` with `extensions.code = "BAD_USER_INPUT"` and `extensions.validationErrors`.
- Customize exception shaping globally via `ValidatorModule.forRoot({ createValidationException: (zodError) => ... })` when integrating legacy REST error envelopes.
