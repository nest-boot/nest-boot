import { ref } from "@mikro-orm/core";

import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { User } from "../../core/entities/user.entity.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SystemAccount } from "./system-account.entity.js";
import { SystemApiKeyEntity } from "./system-api-key.entity.js";
import { UserApiKeyEntity } from "./user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "./workspace-api-key.entity.js";

describe("ApiKey identity accessors", () => {
  it("exposes only the matching owner and its authorization identifiers", () => {
    const workspace = persistedEntity(new Workspace());
    const member = Object.assign(persistedEntity(new WorkspaceMember()), {
      workspace: ref(Workspace, workspace),
    });
    const key = Object.assign(persistedEntity(new WorkspaceApiKeyEntity()), {
      member: ref(WorkspaceMember, member),
    });
    expect(key.ownerType).toBe("workspace_member");
    expect(key.member?.id).toBe(member.id);
    expect(key.memberId).toBe(member.id);
    expect(key.workspaceId).toBe(workspace.id);
    expect(key.user).toBeUndefined();
    expect(key.systemAccount).toBeUndefined();
    expect(() => key.systemAccountId).toThrow("no system-account owner");
  });

  it("exposes a personal key and rejects member-only identifiers", () => {
    const key = persistedEntity(new UserApiKeyEntity());

    const user = persistedEntity(new User());
    key.user = ref(User, user);
    expect(key.ownerType).toBe("user");
    expect(key.user?.id).toBe(user.id);
    expect(key.member).toBeUndefined();
    expect(key.systemAccount).toBeUndefined();
    expect(() => key.memberId).toThrow("no member owner");
    expect(() => key.workspaceId).toThrow("no member owner");

    expect(key.owner.id).toBe(user.id);
  });

  it("exposes system-account and scope-matched audit references independently", () => {
    const account = persistedEntity(new SystemAccount());
    const key = Object.assign(persistedEntity(new SystemApiKeyEntity()), {
      systemAccount: ref(SystemAccount, account),
    });
    expect(key.ownerType).toBe("system_account");
    expect(key.systemAccount?.id).toBe(account.id);
    expect(key.systemAccountId).toBe(account.id);
    expect(key.user).toBeUndefined();
    expect(key.member).toBeUndefined();
    expect(key.createdBy).toBeNull();
    expect(key.lastModifiedBy).toBeNull();
    expect(key.revokedBy).toBeNull();
    const administrator = persistedEntity(new User());
    key.createdByUser = ref(User, administrator);
    key.lastModifiedByUser = ref(User, administrator);
    key.revokedByUser = ref(User, administrator);
    expect(key.createdBy?.id).toBe(administrator.id);
    expect(key.lastModifiedBy?.id).toBe(administrator.id);
    expect(key.revokedBy?.id).toBe(administrator.id);
    expect(key.systemAccountId).toBe(account.id);

    const memberOwner = persistedEntity(new WorkspaceMember());
    const memberActor = persistedEntity(new WorkspaceMember());
    const memberKey = Object.assign(
      persistedEntity(new WorkspaceApiKeyEntity()),
      {
        member: ref(WorkspaceMember, memberOwner),
      },
    );
    expect(memberKey.createdBy).toBeNull();
    expect(memberKey.lastModifiedBy).toBeNull();
    expect(memberKey.revokedBy).toBeNull();
    memberKey.createdByWorkspaceMember = ref(WorkspaceMember, memberActor);
    memberKey.lastModifiedByWorkspaceMember = ref(WorkspaceMember, memberActor);
    memberKey.revokedByWorkspaceMember = ref(WorkspaceMember, memberActor);
    expect(memberKey.createdBy?.id).toBe(memberActor.id);
    expect(memberKey.lastModifiedBy?.id).toBe(memberActor.id);
    expect(memberKey.revokedBy?.id).toBe(memberActor.id);
  });
});
