import type { ObjectQuery } from "@mikro-orm/core";
import { OrderDirection } from "@nest-boot/graphql-connection";

import { UserFileConnection } from "../dtos/user-file.connection.js";
import { WorkspaceFileConnection } from "../dtos/workspace-file.connection.js";
import { UserFile } from "../entities/user-file.entity.js";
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

declare const byUser: ObjectQuery<UserFile>;
await personal.listUserFiles({}, byUser);
await personal.listUserFiles({}, { kind: "user" });
await personal.listUserFiles({}, { kind: { $eq: "user" } });
await shared.listWorkspaceFiles({}, { kind: { $in: ["workspace"] } });
// @ts-expect-error Operators must also use the selected file subtype.
await shared.listWorkspaceFiles({}, { kind: { $eq: "user" } });
// @ts-expect-error A personal file cannot match a workspace discriminator.
await personal.listUserFiles({}, { kind: "workspace" });
// @ts-expect-error File lists require an object predicate.
await personal.listUserFiles({}, [id]);
await personal.listUserFiles({}, { id: { $in: [id] } });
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

const config = {
  subjectType: UserFile,
  connection: UserFileConnection,
  scopeWhere: { user: { $ne: null } },
};
await files.listScopedFiles(config, {}, byUser);
// @ts-expect-error The connection and query must target the same subtype.
await files.listScopedFiles(config, {}, { kind: "workspace" });
await files.listScopedFiles(
  // @ts-expect-error The parent scope must match the connection.
  { ...config, scopeWhere: { kind: "workspace" } },
  {},
);

await personal.listUserFiles({ filter: byUser });
// @ts-expect-error The connection filter uses the personal file discriminator.
await personal.listUserFiles({ filter: { kind: "workspace" } });
await shared.listWorkspaceFiles({
  // @ts-expect-error Only configured sortable fields are accepted.
  orderBy: { field: "mimeType", direction: OrderDirection.ASC },
});
await files.listScopedFiles(
  // @ts-expect-error A personal file config must use a personal file connection.
  { ...config, connection: WorkspaceFileConnection },
  {},
);
await files.getScopedFile(
  { subjectType: UserFile, scopeWhere: { user: id } },
  id,
);
