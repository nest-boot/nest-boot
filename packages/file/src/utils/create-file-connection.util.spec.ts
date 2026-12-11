import { getAuthResourceScope } from "@nest-boot/auth";
import { getConnectionMetadata } from "@nest-boot/graphql-connection";

import { UserFileConnection } from "../dtos/user-file.connection.js";
import { WorkspaceFileConnection } from "../dtos/workspace-file.connection.js";
import { File } from "../entities/file.entity.js";
import { UserFile } from "../objects/user-file.object.js";
import { WorkspaceFile } from "../objects/workspace-file.object.js";

it.each([
  [UserFileConnection, UserFile, "user"],
  [WorkspaceFileConnection, WorkspaceFile, "workspace"],
] as const)(
  "retains the public file resource alongside the underlying entity",
  (connection, subject, scope) => {
    const metadata = getConnectionMetadata<object>(connection);
    expect(metadata.entityClass).toBe(File);
    expect(metadata.resourceClass).toBe(subject);
    expect(getAuthResourceScope(subject)).toBe(scope);
  },
);
