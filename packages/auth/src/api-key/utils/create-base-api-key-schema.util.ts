import {
  EntitySchema,
  type EntitySchemaMetadata,
  type Ref,
} from "@mikro-orm/core";

import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { BaseApiKey } from "../entities/base-api-key.entity.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import type { BaseApiKeySchemaOptions } from "../interfaces/base-api-key-schema-options.interface.js";
import { apiKeyOwnerPolicy } from "./api-key-owner-policy.util.js";
import { quoteSqlIdentifier } from "./quote-sql-identifier.util.js";
import { resolveApiKeyOwnerColumns } from "./resolve-api-key-owner-columns.util.js";

type BaseApiKeySchemaModel = Pick<
  BaseApiKey,
  | "owner"
  | "createdByUser"
  | "createdByWorkspaceMember"
  | "lastModifiedByUser"
  | "lastModifiedByWorkspaceMember"
  | "revokedByUser"
  | "revokedByWorkspaceMember"
> & {
  ownerUser?: Ref<User> | null;
  ownerWorkspaceMember?: Ref<WorkspaceMember> | null;
  ownerSystemAccount?: Ref<SystemAccount> | null;
};

/**
 * Defines only the owner, audit-actor, and policy mappings that depend on enabled features.
 * @param options - Enabled owner targets.
 * @param options.user - Whether user credentials are enabled.
 * @param options.workspace - Whether member credentials are enabled.
 * @param options.system - Whether system credentials are enabled.
 * @returns Abstract native schema inherited by the decorated ApiKey entity.
 */
export function createBaseApiKeySchema({
  user = true,
  workspace = true,
  system = true,
}: BaseApiKeySchemaOptions = {}): EntitySchema<Pick<BaseApiKey, "owner">> {
  const owners = [
    ...(user ? [User] : []),
    ...(workspace ? [WorkspaceMember] : []),
    ...(system ? [SystemAccount] : []),
  ];
  const kinds = [
    ...(user ? ["user"] : []),
    ...(system ? ["system_account"] : []),
    ...(workspace ? ["workspace_member"] : []),
  ];
  if (!owners.length) {
    throw new Error("An API-key schema requires at least one enabled owner");
  }
  const userActor = user || system;
  const workspaceActor = workspace;

  const generatedOwnerExpression = (
    columns: Record<string, string>,
    discriminator: "user" | "workspace_member" | "system_account",
  ): string => {
    const { ownerType, ownerId } = resolveApiKeyOwnerColumns(columns);
    return `(case when ${quoteSqlIdentifier(ownerType)} = '${discriminator}' then ${quoteSqlIdentifier(ownerId)} else null end) stored`;
  };

  const actorRelation = <Target extends typeof User | typeof WorkspaceMember>(
    target: Target,
  ) =>
    ({
      kind: "m:1",
      entity: () => target,
      ref: true,
      hidden: true,
      nullable: true,
      index: true,
      deleteRule: "set null",
    }) as const;

  type SchemaProperties = NonNullable<
    EntitySchemaMetadata<BaseApiKeySchemaModel>["properties"]
  >;
  const properties: Pick<SchemaProperties, "owner"> &
    Partial<Omit<SchemaProperties, "owner">> = {
    owner: {
      kind: "m:1",
      entity: () => owners,
      ref: true,
      discriminator: "owner",
      discriminatorMap: {
        ...(user ? { user: User.name } : {}),
        ...(workspace ? { workspace_member: WorkspaceMember.name } : {}),
        ...(system ? { system_account: SystemAccount.name } : {}),
      },
    },
    ...(user
      ? {
          ownerUser: {
            kind: "m:1",
            entity: () => User,
            ref: true,
            hidden: true,
            nullable: true,
            index: true,
            deleteRule: "cascade",
            generated: (columns) => generatedOwnerExpression(columns, "user"),
          },
        }
      : {}),
    ...(workspace
      ? {
          ownerWorkspaceMember: {
            kind: "m:1",
            entity: () => WorkspaceMember,
            ref: true,
            hidden: true,
            nullable: true,
            index: true,
            deleteRule: "cascade",
            generated: (columns) =>
              generatedOwnerExpression(columns, "workspace_member"),
          },
        }
      : {}),
    ...(system
      ? {
          ownerSystemAccount: {
            kind: "m:1",
            entity: () => SystemAccount,
            ref: true,
            hidden: true,
            nullable: true,
            index: true,
            deleteRule: "cascade",
            generated: (columns) =>
              generatedOwnerExpression(columns, "system_account"),
          },
        }
      : {}),
    ...(userActor
      ? {
          createdByUser: actorRelation(User),
          lastModifiedByUser: actorRelation(User),
          revokedByUser: actorRelation(User),
        }
      : {}),
    ...(workspaceActor
      ? {
          createdByWorkspaceMember: actorRelation(WorkspaceMember),
          lastModifiedByWorkspaceMember: actorRelation(WorkspaceMember),
          revokedByWorkspaceMember: actorRelation(WorkspaceMember),
        }
      : {}),
  };

  return new EntitySchema<BaseApiKeySchemaModel>({
    class: BaseApiKey,
    abstract: true,
    policies: [apiKeyOwnerPolicy(workspace)],
    checks: [
      {
        name: "api_key_owner_type_check",
        expression: (columns) =>
          `${quoteSqlIdentifier(resolveApiKeyOwnerColumns(columns).ownerType)} in (${kinds.map((kind) => `'${kind}'`).join(", ")})`,
      },
      ...(userActor && workspaceActor
        ? [
            {
              name: "api_key_actor_scope_check",
              expression: (columns: Record<string, string>) => {
                const ownerType = quoteSqlIdentifier(
                  resolveApiKeyOwnerColumns(columns).ownerType,
                );
                const userNulls = [
                  "createdByUser",
                  "lastModifiedByUser",
                  "revokedByUser",
                ]
                  .map((prop) => `${quoteSqlIdentifier(columns[prop])} is null`)
                  .join(" and ");
                const memberNulls = [
                  "createdByWorkspaceMember",
                  "lastModifiedByWorkspaceMember",
                  "revokedByWorkspaceMember",
                ]
                  .map((prop) => `${quoteSqlIdentifier(columns[prop])} is null`)
                  .join(" and ");
                return `(${ownerType} = 'workspace_member' and ${userNulls}) or (${ownerType} <> 'workspace_member' and ${memberNulls})`;
              },
            },
          ]
        : []),
    ],
    properties: properties as SchemaProperties,
  });
}

/** Complete owner mapping for direct ORM consumers; register alongside ApiKey. */
export const BaseApiKeySchema = createBaseApiKeySchema();
