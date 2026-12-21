import { ref } from "@mikro-orm/core";

import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { User } from "../../core/entities/user.entity.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { omitApiKeyHash } from "../utils/omit-api-key-hash.util.js";
import { SystemAccount } from "./system-account.entity.js";
import { SystemApiKey } from "./system-api-key.entity.js";
import { UserApiKey } from "./user-api-key.entity.js";
import { WorkspaceApiKey } from "./workspace-api-key.entity.js";

describe("API key authorization conditions", () => {
  it("evaluates workspace and member conditions against the current concrete identity", () => {
    const workspace = persistedEntity(new Workspace());
    const member = Object.assign(persistedEntity(new WorkspaceMember()), {
      workspace: ref(Workspace, workspace),
    });
    const key = new WorkspaceApiKey();
    key.member = ref(WorkspaceMember, member);
    const ability = new AuthAbility([
      {
        action: "write",
        subject: WorkspaceApiKey,
        conditions: { workspaceId: workspace.id, memberId: member.id },
      },
    ]);
    expect(ability.can("write", key)).toBe(true);
    expect(key).not.toHaveProperty("user");
    expect(key).not.toHaveProperty("systemAccount");

    const otherWorkspace = persistedEntity(new Workspace());
    const otherMember = Object.assign(persistedEntity(new WorkspaceMember()), {
      workspace: ref(Workspace, otherWorkspace),
    });
    key.member = ref(WorkspaceMember, otherMember);
    expect(ability.can("write", key)).toBe(false);
    Object.assign(key, { name: "Renamed" });
    expect(key.member.id).toBe(otherMember.id);
    expect(ability.can("write", key)).toBe(false);
  });

  it("preserves account-based conditions on copies without hashes", () => {
    const account = persistedEntity(new SystemAccount());
    const otherAccount = persistedEntity(new SystemAccount());
    const ability = new AuthAbility([
      {
        action: "write",
        subject: SystemApiKey,
        conditions: { systemAccountId: account.id },
      },
    ]);
    for (const owner of [account, otherAccount]) {
      const record = Object.assign(persistedEntity(new SystemApiKey()), {
        systemAccount: ref(SystemAccount, owner),
        key: "credential-hash",
      });
      const view = omitApiKeyHash(record);
      expect(ability.can("write", record)).toBe(owner === account);
      expect(ability.can("write", view)).toBe(owner === account);
      expect(view).not.toHaveProperty("key");
      expect(view).not.toHaveProperty("user");
      expect(view).not.toHaveProperty("member");
    }
  });

  it("keeps user conditions bound to the assigned user across partial updates", () => {
    const user = persistedEntity(new User());
    const anotherUser = persistedEntity(new User());
    const key = new UserApiKey();
    key.user = ref(User, user);
    const ability = new AuthAbility([
      {
        action: "read",
        subject: UserApiKey,
        conditions: { "user.id": user.id },
      },
    ]);
    expect(ability.can("read", key)).toBe(true);
    key.user = ref(User, anotherUser);
    expect(ability.can("read", key)).toBe(false);
    Object.assign(key, { name: "Renamed" });
    expect(key.user.id).toBe(anotherUser.id);
    expect(key).not.toHaveProperty("member");
    expect(key).not.toHaveProperty("systemAccount");
  });

  it("omits foreign-scope identifiers from personal credentials", () => {
    const key = new UserApiKey();
    key.user = ref(User, persistedEntity(new User()));
    expect(key).not.toHaveProperty("memberId");
    expect(key).not.toHaveProperty("workspaceId");
    expect(key).not.toHaveProperty("systemAccountId");
  });
});
