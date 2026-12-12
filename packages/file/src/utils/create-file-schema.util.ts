import {
  EntitySchema,
  type FilterQuery,
  MetadataStorage,
  Utils,
} from "@mikro-orm/core";
import { User, Workspace, WorkspaceMember } from "@nest-boot/auth";

import { File } from "../entities/file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";
import type { FileMappingOptions } from "../interfaces/file-mapping-options.interface.js";

/**
 * Clones File metadata with the enabled user/workspace owner mappings, indexes, filters and RLS policy.
 * @param options - Enabled file ownership scopes.
 * @param options.user - Whether user-owned files are enabled.
 * @param options.workspace - Whether workspace-owned files are enabled.
 * @returns Independent EntitySchema for the File entity.
 */
export function createFileSchema({
  user = true,
  workspace = true,
}: FileMappingOptions = {}): EntitySchema<File> {
  if (!user && !workspace) {
    throw new Error("A file schema requires at least one enabled owner");
  }

  const definition = Object.values(MetadataStorage.getMetadata()).find(
    (entry) => entry.class === File,
  );
  if (!definition) {
    throw new Error("Missing File entity metadata");
  }
  const cloned = Utils.copy(definition, false);
  cloned.policies = [...definition.policies];
  cloned.indexes = [...definition.indexes];
  cloned.uniques = [...definition.uniques];
  cloned.checks = [...definition.checks];
  cloned.triggers = [...definition.triggers];
  cloned.filters = { ...definition.filters };

  const schema = EntitySchema.fromMetadata<File>(cloned);

  if (user) {
    schema.addManyToOne("user", User.name, {
      entity: () => User,
      ref: true,
      nullable: true,
      deleteRule: "set null",
    });
    schema.addIndex({ properties: ["user", "createdAt"] });
    schema.addUnique({ properties: ["user", "id"] });
  }

  if (workspace) {
    schema.addManyToOne("workspace", Workspace.name, {
      entity: () => Workspace,
      ref: true,
      nullable: true,
      deleteRule: "set null",
    });
    schema.addManyToOne("createdBy", WorkspaceMember.name, {
      entity: () => WorkspaceMember,
      ref: true,
      nullable: true,
      deleteRule: "set null",
    });
    schema.addManyToOne("lastModifiedBy", WorkspaceMember.name, {
      entity: () => WorkspaceMember,
      ref: true,
      nullable: true,
      deleteRule: "set null",
    });
    schema.addIndex({ properties: ["workspace", "createdAt"] });
    schema.addUnique({ properties: ["workspace", "id"] });
    schema.meta.triggers.push({
      name: "set_last_modified_by",
      timing: "before",
      events: ["insert", "update"],
      body: (columns) => {
        const workspaceColumn = columns.workspace.replaceAll('"', '""');
        const lastModifiedAt = columns.lastModifiedAt.replaceAll('"', '""');
        const lastModifiedBy = columns.lastModifiedBy.replaceAll('"', '""');
        return `if new."${workspaceColumn}" is not null and new."${lastModifiedAt}" is not null and (tg_op = 'INSERT' or new."${lastModifiedAt}" is distinct from old."${lastModifiedAt}") and (tg_op = 'INSERT' and new."${lastModifiedBy}" is null or tg_op = 'UPDATE' and new."${lastModifiedBy}" is not distinct from old."${lastModifiedBy}") then new."${lastModifiedBy}" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."${lastModifiedBy}"); end if; return new;`;
      },
    });
  }

  schema.meta.triggers.push({
    name: "preserve_owner",
    timing: "before",
    events: ["update"],
    body: (columns) => {
      const kind = columns.kind.replaceAll('"', '""');
      const checks = [`new."${kind}" is distinct from old."${kind}"`];
      if (user) {
        const userColumn = columns.user.replaceAll('"', '""');
        checks.push(
          `(new."${userColumn}" is not null and new."${userColumn}" is distinct from old."${userColumn}")`,
        );
      }
      if (workspace) {
        const workspaceColumn = columns.workspace.replaceAll('"', '""');
        checks.push(
          `(new."${workspaceColumn}" is not null and new."${workspaceColumn}" is distinct from old."${workspaceColumn}")`,
        );
      }
      return `if ${checks.join(" or ")} then raise exception 'File owner cannot be changed' using errcode = '42501'; end if; return new;`;
    },
  });

  const activeOwnerCondition: FilterQuery<File> =
    user && workspace
      ? { $or: [{ user: { $ne: null } }, { workspace: { $ne: null } }] }
      : user
        ? { user: { $ne: null } }
        : { workspace: { $ne: null } };

  const orphanedCondition: FilterQuery<File> = {
    ...(user ? { user: null } : {}),
    ...(workspace ? { workspace: null } : {}),
  };

  schema.meta.filters.activeFile = {
    name: "activeFile",
    cond: {
      ...activeOwnerCondition,
      status: FileStatus.READY,
    },
    default: true,
  };

  schema.addIndex({
    properties: ["id"],
    where: {
      $or: [orphanedCondition, { status: { $ne: FileStatus.READY } }],
    },
  });

  if (user && workspace) {
    schema.meta.checks.push(
      {
        name: "file_owner_check",
        expression: (columns) =>
          `("${columns.user.replaceAll('"', '""')}" is null or "${columns.kind.replaceAll('"', '""')}" = 'user') and ("${columns.workspace.replaceAll('"', '""')}" is null or "${columns.kind.replaceAll('"', '""')}" = 'workspace')`,
      },
      {
        name: "file_user_audit_check",
        expression: (columns) => {
          const kind = columns.kind.replaceAll('"', '""');
          const createdBy = columns.createdBy.replaceAll('"', '""');
          const lastModifiedBy = columns.lastModifiedBy.replaceAll('"', '""');
          return `"${kind}" <> 'user' or ("${createdBy}" is null and "${lastModifiedBy}" is null)`;
        },
      },
    );
  }

  const rlsPredicate = (columns: Record<keyof File, string>) => {
    const clauses: string[] = [];
    const userColumn = user ? columns.user.replaceAll('"', '""') : undefined;
    const workspaceColumn = workspace
      ? columns.workspace.replaceAll('"', '""')
      : undefined;
    if (userColumn) {
      clauses.push(
        workspaceColumn
          ? `("${userColumn}" = nullif(current_setting('app.auth.user.id', true), '')::uuid and "${workspaceColumn}" is null)`
          : `"${userColumn}" = nullif(current_setting('app.auth.user.id', true), '')::uuid`,
      );
    }
    if (workspaceColumn) {
      clauses.push(
        userColumn
          ? `("${workspaceColumn}" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid and "${userColumn}" is null)`
          : `"${workspaceColumn}" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid`,
      );
    }
    return clauses.length > 1 ? `(${clauses.join(" or ")})` : clauses[0];
  };

  schema.meta.policies.unshift({
    command: "all",
    roles: ["authenticated"],
    using: rlsPredicate,
    check: rlsPredicate,
  });

  return schema;
}
