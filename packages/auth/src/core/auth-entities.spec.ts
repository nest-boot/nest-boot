import { MetadataStorage } from "@mikro-orm/core";

import { ApiKey } from "../api-key/entities/api-key.entity.js";
import { SystemAccount } from "../api-key/entities/system-account.entity.js";
import { createApiKeySchema } from "../api-key/utils/create-api-key-schema.util.js";
import { Workspace } from "../workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../workspace/entities/workspace-member.entity.js";
import { entities } from "./auth-entities.js";
import { workspaceEntities } from "./auth-entities.js";
import { Account } from "./entities/account.entity.js";
import { Session } from "./entities/session.entity.js";
import { User } from "./entities/user.entity.js";
import { Verification } from "./entities/verification.entity.js";

describe("built-in auth entity field ownership", () => {
  it.each([
    [Account, ["providerId", "accountId", "user"]],
    [ApiKey, ["name", "searchableName", "key", "lastModifiedAt"]],
    [SystemAccount, ["permissions", "createdBy", "enabled"]],
    [Session, ["user", "token", "expiresAt"]],
    [User, ["name", "email"]],
    [Verification, ["identifier", "value"]],
    [Workspace, ["name", "members"]],
    [WorkspaceInvitation, ["email", "workspace", "inviter"]],
    [WorkspaceMember, ["name", "email", "user", "workspace"]],
  ] as const)("%s owns its persistence fields", (entity, fields) => {
    const registered = [...entities, ...workspaceEntities].find(
      (entry) => (typeof entry === "function" ? entry : entry.class) === entity,
    );
    expect(registered).toBeDefined();
    const metadata =
      registered && typeof registered !== "function"
        ? registered.init().meta
        : Object.values(MetadataStorage.getMetadata()).find(
            (meta) => meta.class === entity,
          );
    expect(!!metadata?.abstract).toBe(entity === ApiKey);
    for (const field of fields) {
      expect(metadata?.properties).toHaveProperty(field);
    }
  });

  it("isolates feature-dependent mappings on the same STI root", () => {
    const full = createApiKeySchema();
    const personal = createApiKeySchema({ workspace: false, system: false });
    expect(full.class).toBe(ApiKey);
    expect(personal.class).toBe(ApiKey);
    expect(full.properties).toHaveProperty("createdByWorkspaceMember");
    expect(personal.properties).not.toHaveProperty("createdByWorkspaceMember");
    expect(personal.properties).toHaveProperty("createdByUser");
    expect(full.meta.policies).toHaveLength(1);
    expect(personal.meta.policies).toHaveLength(1);
    expect(full.meta.checks).toHaveLength(4);
    expect(personal.meta.checks).toHaveLength(3);
  });
});
