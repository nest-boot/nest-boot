import { EntitySchema, MetadataStorage, Utils } from "@mikro-orm/core";

import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { ApiKey } from "../entities/api-key.entity.js";
import type { ApiKeySchemaOptions } from "../interfaces/api-key-schema-options.interface.js";
import { apiKeyOwnerPolicy } from "./api-key-owner-policy.util.js";
import { quoteSqlIdentifier } from "./quote-sql-identifier.util.js";

/**
 * Adds the enabled audit relations, integrity checks and policies to the STI root.
 * @param options - Enabled owner targets.
 * @param options.user - Whether user credentials are enabled.
 * @param options.workspace - Whether member credentials are enabled.
 * @param options.system - Whether system credentials are enabled.
 * @returns An independent mapping for ApiKey.
 */
export function createApiKeySchema({
  user = true,
  workspace = true,
  system = true,
}: ApiKeySchemaOptions = {}): EntitySchema<ApiKey> {
  const owners = [
    ...(user ? [["user", "user"]] : []),
    ...(workspace ? [["workspace_member", "member"]] : []),
    ...(system ? [["system_account", "systemAccount"]] : []),
  ];
  if (!owners.length) {
    throw new Error("An API-key schema requires at least one enabled owner");
  }
  const definition = Object.values(MetadataStorage.getMetadata()).find(
    (entry) => entry.class === ApiKey,
  );
  if (!definition) {
    throw new Error("Missing ApiKey entity metadata");
  }
  const metadata = Utils.copy(definition, false);
  metadata.properties = { ...definition.properties };
  metadata.policies = [
    ...definition.policies,
    apiKeyOwnerPolicy(user, workspace),
  ];
  metadata.checks = [...definition.checks];
  const schema = EntitySchema.fromMetadata<ApiKey>(metadata);
  const actor = {
    ref: true,
    hidden: true,
    nullable: true,
    index: true,
    deleteRule: "set null",
  } as const;
  const userFields = [
    "createdByUser",
    "lastModifiedByUser",
    "revokedByUser",
  ] as const;
  const memberFields = [
    "createdByWorkspaceMember",
    "lastModifiedByWorkspaceMember",
    "revokedByWorkspaceMember",
  ] as const;
  if (user || system) {
    for (const field of userFields) {
      schema.addManyToOne(field, User.name, { ...actor, entity: () => User });
    }
  }
  if (workspace) {
    for (const field of memberFields) {
      schema.addManyToOne(field, WorkspaceMember.name, {
        ...actor,
        entity: () => WorkspaceMember,
      });
    }
  }

  schema.meta.checks.push({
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
  });
  if ((user || system) && workspace) {
    schema.meta.checks.push({
      name: "api_key_actor_scope_check",
      expression: (columns: Record<string, string>) => {
        const kind = quoteSqlIdentifier(columns.kind);
        const nulls = (fields: readonly string[]) =>
          fields
            .map((prop) => `${quoteSqlIdentifier(columns[prop])} is null`)
            .join(" and ");
        return `(${kind} = 'workspace_member' and ${nulls(userFields)}) or (${kind} <> 'workspace_member' and ${nulls(memberFields)})`;
      },
    });
  }
  return schema;
}
