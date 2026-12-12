import { getAuthResourceScope } from "@nest-boot/auth";
import { getConnectionMetadata } from "@nest-boot/graphql-connection";

import { UserFileConnection } from "../dtos/user-file.connection.js";
import { WorkspaceFileConnection } from "../dtos/workspace-file.connection.js";
import { UserFile } from "../entities/user-file.entity.js";
import { WorkspaceFile } from "../entities/workspace-file.entity.js";

it.each([
  [UserFileConnection, UserFile, "user"],
  [WorkspaceFileConnection, WorkspaceFile, "workspace"],
] as const)(
  "uses the scoped file entity as its authorization subject",
  (connection, subject, scope) => {
    const metadata = getConnectionMetadata<object>(connection);
    expect(metadata.entityClass).toBe(subject);
    expect(getAuthResourceScope(subject)).toBe(scope);
  },
);
