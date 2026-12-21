import { OrderDirection } from "@nest-boot/graphql-connection";

import { UserFileConnection } from "../dtos/user-file.connection.js";
import { WorkspaceFileConnection } from "../dtos/workspace-file.connection.js";
import { UserFile } from "../entities/user-file.entity.js";
import type { ScopedFileWhere } from "../types/scoped-file-where.type.js";
import type { FileService } from "./file.service.js";
import type { UserFileService } from "./user-file.service.js";
import type { WorkspaceFileService } from "./workspace-file.service.js";

declare const files: FileService;
declare const personal: UserFileService;
declare const shared: WorkspaceFileService;
declare const id: string;
declare const userFile: UserFile;

await files.signScopedFileUrl(userFile, UserFile);
// @ts-expect-error Signing requires the expected file scope.
await files.signScopedFileUrl(userFile);

declare const byUser: ScopedFileWhere<UserFile>;
await personal.listUserFiles({}, byUser);
await personal.listUserFiles({}, [id]);
await personal.listUserFiles({}, { $in: [id] });

const byName = { filename: { $ilike: "%.pdf" } };
await personal.listUserFiles({}, byName);
await shared.listWorkspaceFiles(
  {},
  {
    $and: [byName, { workspace: id }],
    $or: [{ createdBy: id }, { lastModifiedBy: id }],
  },
);
await personal.listUserFiles(
  {},
  { $or: [{ user: id }, { id: { $in: [id] } }] },
);

const personalOnly = { filename: "notes.txt", user: id };
const workspaceOnly = { filename: "notes.txt", workspace: id };

// @ts-expect-error User ownership is not mapped on workspace files.
await shared.listWorkspaceFiles({}, personalOnly);
// @ts-expect-error Workspace ownership is not mapped on personal files.
await personal.listUserFiles({}, { $not: { $or: [workspaceOnly] } });
// @ts-expect-error Audit members are only mapped on workspace files.
await personal.listUserFiles({}, { createdBy: id });
// @ts-expect-error Subtype convenience getters are not mapped columns.
await shared.listWorkspaceFiles({}, { workspaceId: id });

// @ts-expect-error A null workspace predicate still names an unmapped column.
await personal.listUserFiles({}, { workspace: null });

const config = {
  subjectType: UserFile,
  connection: UserFileConnection,
  scopeWhere: { user: { $ne: null } },
};
// @ts-expect-error The shared list implementation must also enforce the subject's scope.
await files.listScopedFiles(config, {}, workspaceOnly);
// @ts-expect-error The scope predicate uses the same mapped fields as caller criteria.
await files.listScopedFiles({ ...config, scopeWhere: workspaceOnly }, {});

// @ts-expect-error A personal connection cannot filter by workspace ownership.
await personal.listUserFiles({ filter: workspaceOnly });
await shared.listWorkspaceFiles({
  // @ts-expect-error Only configured sortable fields are accepted.
  orderBy: { field: "mimeType", direction: OrderDirection.ASC },
});
// @ts-expect-error Collection operators need a collection property.
await personal.listUserFiles({}, { $some: { filename: "notes.txt" } });
await files.listScopedFiles(
  // @ts-expect-error A personal file config must use a personal file connection.
  { ...config, connection: WorkspaceFileConnection },
  {},
);
await files.getScopedFile(
  { subjectType: UserFile, scopeWhere: { user: id, workspace: null } },
  id,
);
