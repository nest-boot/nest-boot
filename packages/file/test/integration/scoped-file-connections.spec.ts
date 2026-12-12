import { User, Workspace } from "@nest-boot/auth";
import { getResourceOwnerType } from "@nest-boot/database";
import { getConnectionMetadata } from "@nest-boot/graphql-connection";

import {
  UserFile,
  UserFileConnection,
  WorkspaceFile,
  WorkspaceFileConnection,
} from "../../src/index.js";

it.each([
  [UserFileConnection, UserFile, User],
  [WorkspaceFileConnection, WorkspaceFile, Workspace],
] as const)(
  "uses the scoped file entity as its authorization subject",
  (connection, subject, owner) => {
    const metadata = getConnectionMetadata<object>(connection);
    expect(metadata.entityClass).toBe(subject);
    expect(getResourceOwnerType(subject)).toBe(owner);
  },
);
