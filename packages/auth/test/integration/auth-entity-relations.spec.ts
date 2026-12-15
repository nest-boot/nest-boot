import { MetadataStorage } from "@mikro-orm/core";

import { Account } from "../../src/core/entities/account.entity.js";
import { Session } from "../../src/core/entities/session.entity.js";
import { User } from "../../src/core/entities/user.entity.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../../src/workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";

for (const [entity, field, target, options] of [
  [Account, "user", User, { ref: true, deleteRule: "cascade" }],
  [Session, "user", User, { ref: true, deleteRule: "cascade" }],
  [Session, "impersonatedBy", User, { nullable: true, deleteRule: "cascade" }],
  [WorkspaceInvitation, "inviter", User, { deleteRule: "cascade" }],
  [WorkspaceInvitation, "workspace", Workspace, { deleteRule: "cascade" }],
  [WorkspaceMember, "user", User, { deleteRule: "cascade" }],
  [WorkspaceMember, "workspace", Workspace, { deleteRule: "cascade" }],
  [Workspace, "members", WorkspaceMember, { mappedBy: "workspace" }],
] as const) {
  it(`${entity.name}.${field} targets the built-in class`, () => {
    const metadata = Object.values(MetadataStorage.getMetadata()).find(
      (meta) => meta.class === entity,
    );
    const property = metadata?.properties[field];
    expect(property).toMatchObject(options);
    expect(property?.cascade ?? []).not.toContain("remove");
    if (typeof property?.entity !== "function") {
      throw new Error("Missing class relation");
    }
    expect(property.entity()).toBe(target);
  });
}
