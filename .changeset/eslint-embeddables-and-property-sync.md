---
"@nest-boot/eslint": minor
---

Unify MikroORM `@Entity()` and `@Embeddable()` convention rules and add the `embeddables/<name>.embeddable.ts` model file role:

- Recognize `embeddables/<name>.embeddable.ts` (including `@ObjectType()` + `@Embeddable()` classes) in `@nest-boot/eslint/app` and `@nest-boot/eslint/library` with model-layer import boundaries and `to-one-relation-reference` checks.
- Extend `nest-boot/database-entity-property-config-from-types`, `database-entity-property-opt`, `database-entity-property-definite-assignment`, `database-entity-property-datetime-precision`, and `database-entity-property-no-spread` to `@Embeddable()` classes alongside `@Entity()`.
- Synchronize `@Embedded()` options (`() => Target` / `() => [A, B]`, `array: true`, and `nullable: true`) and to-one relation `nullable` options (`@ManyToOne`, `@OneToOne`, `@TenantManyToOne`, `@UserManyToOne`, `@WorkspaceManyToOne`, and `@WorkspaceMemberManyToOne`) from TypeScript property types, infer `@Embedded()` on `@Embeddable()`-typed properties, and wrap initialized `@Embedded()` properties in `Opt<T>`.
- Skip `@Formula()`, `@SerializedPrimaryKey()`, `static` / `#private` fields, and undecorated `private`, `protected`, or computed properties instead of inserting `@Property()`.
