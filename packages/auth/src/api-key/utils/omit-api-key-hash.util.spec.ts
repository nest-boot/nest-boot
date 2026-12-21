import { ref } from "@mikro-orm/core";

import { AuthAbility } from "../../common/auth.ability.js";
import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { SystemApiKey } from "../entities/system-api-key.entity.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { omitApiKeyHash } from "./omit-api-key-hash.util.js";

describe("omitApiKeyHash", () => {
  it.each([
    {
      entity: UserApiKey,
      property: "user",
      owner: () => ref(User, new User()),
    },
    {
      entity: WorkspaceApiKey,
      property: "member",
      owner: () => ref(WorkspaceMember, new WorkspaceMember()),
    },
    {
      entity: SystemApiKey,
      property: "systemAccount",
      owner: () => ref(SystemAccount, new SystemAccount()),
    },
  ])(
    "preserves authorization conditions and managed state for $entity.name snapshots",
    ({ owner, entity, property }) => {
      const key = new entity();
      Object.assign(key, {
        [property]: owner(),
        key: "stored-credential-hash",
        searchableName: "private",
      });
      const ability = new AuthAbility([
        { action: "read", subject: entity, conditions: { id: key.id } },
      ]);
      const snapshot = omitApiKeyHash(key);

      expect(snapshot).toBeInstanceOf(entity);
      expect(snapshot).not.toHaveProperty("key");
      expect(snapshot).not.toHaveProperty("searchableName");
      expect(snapshot).not.toBe(key);
      snapshot.permissions.push("snapshot-only");
      expect(key.permissions).not.toContain("snapshot-only");
      expect(snapshot).toHaveProperty(property, Reflect.get(key, property));
      for (const legacyField of ["owner", "ownerId", "ownerType"]) {
        expect(snapshot).not.toHaveProperty(legacyField);
        expect(key).not.toHaveProperty(legacyField);
      }
      expect(key.constructor).toBe(entity);
      expect(key.key).toBe("stored-credential-hash");
      expect(ability.can("read", key)).toBe(true);
      expect(ability.can("read", snapshot)).toBe(true);
      expect(
        ability.can(
          "read",
          Object.assign(omitApiKeyHash(key), {
            id: "another-key",
          }),
        ),
      ).toBe(false);
    },
  );
});
