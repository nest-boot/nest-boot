# Entities, Mixins, Search, Vectors & Encryption

## Model an entity

Use `DatabaseModule.forFeature({ entities: [Order], primaryKey: { type: "bigint", generate: () => String(sonyflake.nextId()) } })` to preserve existing bigint IDs. Supply a synchronous, globally unique generator and avoid converting through JavaScript numbers. `uuid` and `text` are also supported. Extend `BaseEntity` directly and construct entities after ORM discovery. Async feature factories return the same options. Use `repository.create(data)` to run the current connection’s `onCreate` hook immediately. For drafts pass `{ persist: false }`. Direct construction leaves the ID unset until flush. Native inserts skip the hook and require an ID.

The default provider reads decorator metadata. Set scalar types and relation targets explicitly. Use `eslint --fix` to align supported decorators with property types.

```ts
import { Collection, type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Check,
  Entity,
  Enum,
  OneToMany,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { WorkspaceManyToOne, mixinWorkspace } from "@nest-boot/auth";
import {
  BaseEntity,
  mixinPosition,
  SearchableProperty,
} from "@nest-boot/database";
import { Field, Int, ObjectType } from "@nest-boot/graphql";

import { Project } from "@/app/project/entities/project.entity.js";

import { IssuePriority } from "../enums/issue-priority.enum.js";

@ObjectType({ description: "Tracked work item within a workspace." })
@Entity()
@Unique({ properties: ["workspace", "number"] })
@Check({
  name: "issue_estimate_range",
  expression: "estimate is null or (estimate >= 1 and estimate <= 100)",
})
export class Issue extends mixinPosition(mixinWorkspace(BaseEntity)) {
  @Field(() => Int, {
    description: "Sequential workspace-scoped issue number.",
  })
  @Property({ type: t.integer })
  number!: number;

  @Field(() => String, { description: "Short summary of the issue." })
  @Property({ type: t.string })
  title!: string;

  @Field(() => String, {
    nullable: true,
    description: "Optional Markdown description of the issue.",
  })
  @Property({ type: t.text, nullable: true })
  description: string | null = null;

  @Field(() => IssuePriority, {
    description: "Scheduling priority assigned to the issue.",
  })
  @Enum(() => IssuePriority)
  priority: Opt<IssuePriority> = IssuePriority.NO_PRIORITY;

  @Field(() => Int, {
    nullable: true,
    description: "Optional effort estimate between 1 and 100.",
  })
  @Property({ type: t.integer, nullable: true })
  estimate: number | null = null;

  @WorkspaceManyToOne(() => Project, { nullable: true })
  project: Ref<Project> | null = null;

  @SearchableProperty({ properties: ["title", "description"], nullable: true })
  searchableText: string | null = null;
}
```

## Built-In Entity Mixins & Helpers

Name entity capability interfaces `HasXxx` (for example `HasPosition`, `HasSoftDelete`, `HasUser`, `HasWorkspace`, and `HasWorkspaceMember`). Use `WithXxx` for composed types and generated class names such as `BaseEntityWithPosition`.

- **Fractional ordering (`mixinPosition` & `generatePositions`)**:
  `mixinPosition(BaseEntity)` adds `position: string` (`TEXT COLLATE "C"` with ASCII Base-94 check constraint). Use `undefined` for a missing neighbor. Allocate keys between neighbors with `const [pos] = generatePositions(prevPos, nextPos)` (or `generatePositions(prev, next, count)` for bulk inserts). Custom secondary sort columns (such as `subIssuePosition`) should also specify `columnType: 'text collate "C"'`.
- **Soft delete (`mixinSoftDelete`)**:
  `mixinSoftDelete(BaseEntity)` adds indexed `deletedAt: Date | null` and attaches restrictive RLS policies hiding soft-deleted rows and blocking physical `DELETE`. Pass `{ policies: false }` if regular authenticated users need recycle-bin access to query and restore deleted rows.
- **Multi-tenant scoping (`mixinTenant` & `@TenantManyToOne`)**:
  For custom tenant models outside `@nest-boot/auth`, `mixinTenant(BaseEntity, { property: { entity: () => Tenant, name: "tenant" } })` adds the tenant `Ref`, composite `UNIQUE (tenant_id, id)`, a SQL column default from `app.tenant.id`, and an RLS policy. Omit the tenant column or use SQL `DEFAULT` for session assignment. Explicit SQL `NULL` is subject to RLS and column constraints. `DatabaseModule` automatically preserves defaults on shared columns. For standalone schema generation, register `mixinSharedColumnSchemaGenerator` with the driver’s generator in `extensions`. Use `tenantFieldName` for a custom shared column. Composite tenant relations reject `set null` because it would also clear the tenant column. Pair with `@TenantManyToOne(() => Target)` to enforce same-tenant composite foreign keys `(target_id, tenant_id) -> (id, tenant_id)`. (When using `@nest-boot/auth`, prefer `mixinWorkspace` / `mixinUser` / `mixinWorkspaceMember` and `@WorkspaceManyToOne` / `@UserManyToOne`; see `nest-boot-row-level-security`.)
- **Full-text search (`@SearchableProperty`)**:
  Maintains a tokenized `tsvector` column and creates its GIN index. Native inserts skip creation hooks. Set single-source fields with `file.searchableText = toSearchableText(file.filename)` before `insert()`. The helper returns `null` when no words remain. Use `ConnectionBuilder.addField({ ..., fulltext: "searchableText" })` for connection queries.
- **pgvector (`VectorType`)**:
  Map vector embeddings with `@Property({ type: new VectorType(1536), nullable: true }) embedding: number[] | null = null;`. Enable `CREATE EXTENSION IF NOT EXISTS vector;` in an explicit migration before creating vector tables or HNSW indexes.
- **At-rest field encryption (`@EncryptedProperty` from `@nest-boot/database-crypt`)**:
  Encrypts sensitive strings (webhook secrets, OAuth tokens) as Compact JWE in a `TEXT` column using `CryptModule` (`CRYPT_SECRET` or `APP_SECRET` >= 32 chars; optional `{ context: "webhook-secret" }` HKDF domain separation). Encrypted columns cannot be filtered by plaintext value (only `null` / `{ $ne: null }`).
