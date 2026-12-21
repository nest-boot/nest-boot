import {
  type EntityClass,
  type EntityKey,
  EntitySchema,
  MetadataStorage,
  Utils,
} from "@mikro-orm/core";
import { User, Workspace } from "@nest-boot/auth";
import { primaryKeySql } from "@nest-boot/database";

import { FileReference } from "../entities/file-reference.entity.js";
import type { FileMappingOptions } from "../interfaces/file-mapping-options.interface.js";
import type { FileReferenceOwner } from "../types/file-reference-owner.type.js";

/**
 * Clones FileReference metadata with the enabled user/workspace owner mappings, checks and RLS policy.
 * @param owners - Registered owner entity constructors.
 * @param options - Enabled file ownership scopes.
 * @param options.user - Whether user-owned file references are enabled.
 * @param options.workspace - Whether workspace-owned file references are enabled.
 * @returns Independent EntitySchema for the FileReference entity.
 */
export function createFileReferenceSchema(
  owners: readonly EntityClass<FileReferenceOwner>[] = [],
  { user = true, workspace = true }: FileMappingOptions = {},
): EntitySchema<FileReference> {
  if (!user && !workspace) {
    throw new Error(
      "A file reference schema requires at least one enabled owner",
    );
  }

  const definition = Object.values(MetadataStorage.getMetadata()).find(
    (entry) => entry.class === FileReference,
  );
  if (!definition) {
    throw new Error("Missing FileReference entity metadata");
  }
  const cloned = Utils.copy(definition, false);
  cloned.policies = [...definition.policies];
  cloned.indexes = [...definition.indexes];
  cloned.uniques = [...definition.uniques];
  cloned.checks = [...definition.checks];
  cloned.triggers = [...definition.triggers];
  cloned.filters = { ...definition.filters };

  const reference = EntitySchema.fromMetadata<FileReference>(cloned);

  if (user) {
    reference.addManyToOne("user", User.name, {
      entity: () => User,
      ref: true,
      nullable: workspace,
      deleteRule: "cascade",
    });
    reference.addIndex({ properties: ["user", "file"] });
    reference.addUnique({ properties: ["user", "id"] });
  }

  if (workspace) {
    reference.addManyToOne("workspace", Workspace.name, {
      entity: () => Workspace,
      ref: true,
      nullable: user,
      deleteRule: "cascade",
    });
    reference.addIndex({ properties: ["workspace", "file"] });
    reference.addUnique({ properties: ["workspace", "id"] });
  }

  reference.meta.triggers.push({
    name: "preserve_owner",
    timing: "before",
    events: ["update"],
    body: (columns) => {
      const checks: string[] = [];
      if (user) {
        const userColumn = columns.user.replaceAll('"', '""');
        checks.push(`new."${userColumn}" is distinct from old."${userColumn}"`);
      }
      if (workspace) {
        const workspaceColumn = columns.workspace.replaceAll('"', '""');
        checks.push(
          `new."${workspaceColumn}" is distinct from old."${workspaceColumn}"`,
        );
      }
      return `if ${checks.join(" or ")} then raise exception 'File reference owner cannot be changed' using errcode = '42501'; end if; return new;`;
    },
  });

  if (user && workspace) {
    reference.meta.checks.push({
      name: "file_reference_owner_scope_check",
      expression: (columns) =>
        `num_nonnulls("${columns.user.replaceAll('"', '""')}", "${columns.workspace.replaceAll('"', '""')}") = 1`,
    });
  }

  const rlsPredicate = primaryKeySql(
    () => User,
    (columns, type) => {
      const clauses: string[] = [];
      const userColumn = user ? columns.user.replaceAll('"', '""') : undefined;
      const workspaceColumn = workspace
        ? columns.workspace.replaceAll('"', '""')
        : undefined;
      if (userColumn) {
        clauses.push(
          workspaceColumn
            ? `("${userColumn}" = nullif(current_setting('app.auth.user.id', true), '')::${type} and "${workspaceColumn}" is null)`
            : `"${userColumn}" = nullif(current_setting('app.auth.user.id', true), '')::${type}`,
        );
      }
      if (workspaceColumn) {
        clauses.push(
          userColumn
            ? `("${workspaceColumn}" = nullif(current_setting('app.auth.workspace.id', true), '')::${type} and "${userColumn}" is null)`
            : `"${workspaceColumn}" = nullif(current_setting('app.auth.workspace.id', true), '')::${type}`,
        );
      }
      return clauses.length > 1 ? `(${clauses.join(" or ")})` : clauses[0];
    },
  );

  reference.meta.policies.unshift({
    command: "all",
    roles: ["authenticated"],
    using: rlsPredicate,
    check: rlsPredicate,
  });

  for (const owner of owners) {
    reference.addManyToOne(
      `owner${owner.name}` as EntityKey<FileReference>,
      owner.name,
      {
        entity: () => owner,
        ref: true,
        hidden: true,
        nullable: true,
        index: true,
        deleteRule: "cascade",
      },
    );
  }

  return reference;
}
