# Module Configuration, Roles, Permissions & CASL `buildAbility`

## 1. Configuring `AuthModule` (`src/app/app.module.ts`)

Set `primaryKey` on `AuthModule.forRoot` or return it in the async factory to apply one `{ type, generate }` strategy to all enabled Auth entities. The default is UUIDv7. For `bigint`, return signed int64 decimal strings. For `text`, avoid collisions between workspace IDs and slugs. Review existing rows, foreign keys, external references and custom RLS SQL before migrating. Business entities select their keys separately with `DatabaseModule.forFeature`.

Role names and both parts of `resource:action` follow `KebabCaseIdentifier`. Start with a lowercase ASCII letter and use lowercase ASCII letters or digits, with single hyphens only between groups. Role names also exclude `true`, `false` and `null`. GraphQL exposes `billing-plan:read` as `BILLING_PLAN__READ`.

```ts
import { Module } from "@nestjs/common";
import { AuthModule } from "@nest-boot/auth";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Mailer, MailerModule } from "@nest-boot/mailer";
import { Issue } from "@/app/issue/entities/issue.entity.js";
import { Project } from "@/app/project/entities/project.entity.js";

@Module({
  imports: [
    AuthModule.forRootAsync({
      features: {
        workspace: {
          enabled: true,
          permissions: [
            "project-management:read",
            "project-management:write",
            "issue:manage",
            "project:manage",
          ] as const,
          roles: {
            // Same-name roles extend DEFAULT_WORKSPACE_ROLES ("owner" and "member")
            owner: [
              "project-management:read",
              "project-management:write",
              "issue:manage",
              "project:manage",
            ],
            member: ["project-management:read", "project-management:write"],
          },
        },
        admin: { enabled: true },
        apiKey: {
          user: { enabled: true },
          workspace: { enabled: true },
          system: { enabled: true },
        },
      },
      imports: [ConfigModule, MailerModule],
      inject: [ConfigService, Mailer],
      useFactory: (config: ConfigService, mailer: Mailer) => {
        const baseURL = config.getOrThrow("APP_URL");

        return {
          baseURL,
          workspace: {
            sendWorkspaceInvitationEmail: async ({ id, email, workspace }) => {
              const acceptUrl = new URL(
                `/invitations/${id}`,
                baseURL,
              ).toString();
              await mailer.sendMail({
                to: email,
                subject: `Join ${workspace.name}`,
                text: `Accept your invitation: ${acceptUrl}`,
              });
            },
          },
          buildAbility: ({ builder, permissions, workspace, member }) => {
            if (!workspace) {
              return;
            }
            if (permissions.includes("project-management:read")) {
              builder.can("read", [Issue, Project]);
            }
            if (permissions.includes("project-management:write")) {
              builder.can(["create", "update", "delete"], [Issue, Project]);
            }
            if (permissions.includes("issue:manage") && member) {
              builder.can("manage", Issue);
            }
            if (permissions.includes("project:manage") && member) {
              builder.can("manage", Project);
            }
          },
        };
      },
    }),
  ],
})
export class AppModule {}
```

## 2. Authorization Decorators & Imperative Checks

`middleware.includeRoutes` and `middleware.excludeRoutes` control identity resolution. The initial anonymous database session and global guard still apply on excluded routes. The guard accepts sessions, API keys and OAuth grants. Use `@Public()` to permit anonymous access.

| API                                                            | Stage & When to Use                                                                                                                                       |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@Public()`                                                    | Allows anonymous callers while preserving the identity of authenticated callers.                                                                          |
| `@GuardAuthorize(action, Subject)`                             | NestJS `CanActivate` guard stage (runs before pipes/interceptors; stackable with top-down `AND` semantics).                                               |
| `@PreAuthorize(action, Subject \| predicate)`                  | Synchronous fast-path wrapper on Service, Resolver (`@Query`, `@Mutation`, `@ResolveField`), or Controller methods; preserves DataLoader batching.        |
| `authorize(action, entityInstance, field?)`                    | Imperative check inside a Service after loading an entity row; throws `ForbiddenException` when conditional CASL rules reject the instance.               |
| `can(action, subject, field?)`                                 | Returns a boolean for a prepared ability. A missing ability raises `ForbiddenException`.                                                                  |
| `getAuthAbility().authorizeUnrestricted(action, SubjectClass)` | Requires an unconditional, non-field-restricted grant on the entire resource type (used for schema-level actions like managing `CustomFieldDefinition`s). |
| `@PostAuthorize(action \| predicate)`                          | Read-only post-return check (`null`/`undefined` passes through; **never** use on write mutations).                                                        |

## 3. Parameter Decorators & RLS Mixins

- **Transport parameter decorators**: `@AuthUser()`, `@AuthSession()`, `@AuthApiKey()`, `@AuthWorkspace()`, `@AuthWorkspaceMember()`, `@SelectedWorkspace()`.
- **Domain entity RLS mixins**:
  - `mixinWorkspace(BaseEntity)` + `@WorkspaceManyToOne(() => Target, { nullable?, deleteRule? })` (`app.auth.workspace.id`)
  - `mixinUser(BaseEntity)` + `@UserManyToOne(() => Target, ...)` (`app.auth.user.id`)
  - `mixinWorkspaceMember(BaseEntity)` + `@WorkspaceMemberManyToOne(() => Target, ...)` (`app.auth.workspace_member.id`)
