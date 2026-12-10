# Entity/DTO Wiring, 16 Field Types, Limits & Transaction Flow

## 1. Module Registration, Entity, DTO & Service Integration

Call `CustomFieldModule.forFeature([Owner])` in each owning domain module—it wires `CustomFieldDefinition`, `CustomFieldRetentionScheduler`, and `CustomFieldRootResolver` automatically and re-exports `CustomFieldModule` so the domain module can inject `CustomFieldService` directly (`AppModule` does not need to import `CustomFieldModule`; service-only modules that do not own custom fields import bare `CustomFieldModule`):

```ts
// src/app/project/project.module.ts
import { CustomFieldModule } from "@nest-boot/custom-field";
import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { Project } from "./entities/project.entity.js";
import { ProjectRepository } from "./repositories/project.repository.js";
import { ProjectService } from "./services/project.service.js";

@Module({
  imports: [
    DatabaseModule.forFeature({ repositories: [ProjectRepository] }),
    CustomFieldModule.forFeature([Project]),
  ],
  providers: [ProjectService],
  exports: [ProjectService],
})
export class ProjectModule {}
```

```ts
// entities/project.entity.ts
import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { mixinWorkspace } from "@nest-boot/auth";
import { HasCustomFields, mixinCustomFields } from "@nest-boot/custom-field";
import { BaseEntity } from "@nest-boot/database";
import { Field, ObjectType } from "@nest-boot/graphql";

@ObjectType({
  description: "Workspace project with dynamic custom fields.",
  implements: () => [HasCustomFields],
})
@Entity()
export class Project extends mixinCustomFields(mixinWorkspace(BaseEntity)) {
  @Field(() => String, { description: "Display name of the project." })
  @Property({ type: t.string })
  name!: string;
}
```

```ts
// dtos/create-project.input.ts & update-project.input.ts
import { mixinCustomFieldsInput } from "@nest-boot/custom-field";
import { Field, InputType, PartialType } from "@nest-boot/graphql";
import { ZodField, ZodPartialType } from "@nest-boot/validator";

@InputType({ description: "Input payload for creating a project." })
export class CreateProjectInput extends mixinCustomFieldsInput() {
  @Field(() => String, { description: "Display name of the project." })
  @ZodField((z) => z.string().trim().min(1).max(120))
  name!: string;
}

@InputType({ description: "Input payload for updating a project." })
export class UpdateProjectInput extends ZodPartialType(
  CreateProjectInput,
  PartialType,
) {}
```

Inside `ProjectService`:

```ts
// On create: ALWAYS call applyValueChanges inside em.transactional so required fields are checked
const project = this.projectRepository.create({
  workspace: workspace.id,
  name: input.name,
});
await this.customFieldService.applyValueChanges(
  em,
  project,
  "create",
  input.customFields ?? [],
);
em.persist(project);

// On update: apply patch when customFields is provided
if (input.customFields?.length) {
  await this.customFieldService.applyValueChanges(
    em,
    project,
    "update",
    input.customFields,
  );
}
```

## 2. Supported `CustomFieldType` Values & Wire Encoding

Keys must match `/^[a-z][a-z0-9_]{0,63}$/`. Write `value` as a GraphQL `String` (or `null` to clear); read typed values from `jsonValue`:

| `CustomFieldType`                                                                                | Input `value` (`String`) Example        | Validation & Payload Limit                                                                                                       |
| ------------------------------------------------------------------------------------------------ | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `TEXT`                                                                                           | `"Enterprise"`                          | Single-line (no `\r`/`\n`), max 64 KiB UTF-8; optional `options` **or** `regex` (RE2, `<=512` chars). Non-empty when `required`. |
| `TEXTAREA`                                                                                       | `"Line 1\nLine 2"`                      | Multi-line text, max 64 KiB UTF-8; optional `regex`. Non-empty when `required`.                                                  |
| `INTEGER`                                                                                        | `"42"`                                  | 32-bit safe integer (`z.int()`); optional `min` / `max` (`0` satisfies `required`).                                              |
| `DECIMAL`                                                                                        | `"19.95"`                               | Exact decimal in `(-1e13, 1e13)`, max 9 fractional digits; optional `min` / `max`.                                               |
| `BOOLEAN`                                                                                        | `"true"` / `"false"`                    | Boolean JSON literal (`false` satisfies `required`).                                                                             |
| `DATE`                                                                                           | `"2026-12-08"`                          | ISO calendar date `YYYY-MM-DD`.                                                                                                  |
| `DATETIME`                                                                                       | `"2026-12-08T15:30:00Z"`                | ISO datetime with explicit timezone offset (`Z` or `±HH:MM`).                                                                    |
| `URL`                                                                                            | `"https://example.com"`                 | Max 2 KiB UTF-8; schemes `http`, `https`, `mailto`, `sms`, `tel` only.                                                           |
| `MONEY`                                                                                          | `'{"amount":"99.50","currency":"USD"}'` | Max 64 KiB; decimal string `amount` + 3-letter uppercase `currency`.                                                             |
| `JSON`                                                                                           | `'{"tier":"gold"}'`                     | Max 128 KiB UTF-8, streaming parser max depth 32, lossless numbers, forbids root `"null"` (use `value: null`) and `__proto__`.   |
| `*_LIST` (`TEXT_LIST`, `INTEGER_LIST`, `DECIMAL_LIST`, `DATE_LIST`, `DATETIME_LIST`, `URL_LIST`) | `'["a","b"]'` or `'[1,2]'`              | Flat JSON array, max 128 items, max 2 MiB UTF-8, item rules match base scalar (non-empty array when `required`).                 |

## 3. Background Cleanup & Retention Rules

- `deleteCustomFieldDefinition(id)` soft-deletes the definition (`deletedAt`), immediately hiding values and allowing the same `key` to be re-created right away.
- The hourly `CustomFieldRetentionScheduler` (`@Cron("0 * * * *")` on the `schedule` queue) drains up to 100 short `SKIP LOCKED` transactions per run, removing `definition.id` keys from owner `custom_fields` JSONB maps (including soft-deleted/trashed owner rows) in batches of 100 before physically removing the `CustomFieldDefinition` row.
- Ensure the worker database role has RLS / table permission to update all registered owner rows (including trashed rows). Temporarily removing an owner from `CustomFieldModule.forFeature([Owner])` pauses cleanup for that owner type.
