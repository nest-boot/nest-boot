import { EntitySchema, type EntitySchemaMetadata } from "@mikro-orm/core";

import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { BaseApiKey } from "../entities/base-api-key.entity.js";
import type { BaseApiKeySchemaOptions } from "../interfaces/base-api-key-schema-options.interface.js";
import { apiKeyOwnerPolicy } from "./api-key-owner-policy.util.js";
import { quoteSqlIdentifier } from "./quote-sql-identifier.util.js";

type BaseApiKeySchemaModel = Pick<
  BaseApiKey,
  | "createdByUser"
  | "createdByWorkspaceMember"
  | "lastModifiedByUser"
  | "lastModifiedByWorkspaceMember"
  | "revokedByUser"
  | "revokedByWorkspaceMember"
>;

/**
 * Defines only the audit, integrity and policy mappings that depend on enabled features.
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
}: BaseApiKeySchemaOptions = {}): EntitySchema<BaseApiKeySchemaModel> {
  const owners = [
    ...(user ? [["user", "user"]] : []),
    ...(workspace ? [["workspace_member", "member"]] : []),
    ...(system ? [["system_account", "systemAccount"]] : []),
  ];
  if (!owners.length) {
    throw new Error("An API-key schema requires at least one enabled owner");
  }
  const userActor = user || system;
  const workspaceActor = workspace;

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
  const properties: Partial<SchemaProperties> = {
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
    policies: [apiKeyOwnerPolicy(user, workspace)],
    checks: [
      {
        name: "api_key_owner_check",
        expression: (columns: Record<string, string>) => {
          const kind = quoteSqlIdentifier(columns.kind);
          const keys = owners.map(([, property]) =>
            quoteSqlIdentifier(columns[property]),
          );
          const matches = owners.map(
            ([value], index) =>
              `(${kind} = '${value}' and ${keys[index]} is not null)`,
          );
          return `num_nonnulls(${keys.join(", ")}) = 1 and (${matches.join(" or ")})`;
        },
      },
      ...(userActor && workspaceActor
        ? [
            {
              name: "api_key_actor_scope_check",
              expression: (columns: Record<string, string>) => {
                const kind = quoteSqlIdentifier(columns.kind);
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
                return `(${kind} = 'workspace_member' and ${userNulls}) or (${kind} <> 'workspace_member' and ${memberNulls})`;
              },
            },
          ]
        : []),
    ],
    properties: properties as SchemaProperties,
  });
}

/** Complete audit and policy mapping for direct ORM consumers. */
export const BaseApiKeySchema = createBaseApiKeySchema();
