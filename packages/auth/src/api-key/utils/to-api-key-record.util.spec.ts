import { ref } from "@mikro-orm/core";
import * as fc from "fast-check";

import { AuthAbility } from "../../common/auth.ability.js";
import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { SystemApiKey } from "../entities/system-api-key.entity.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { toApiKeyRecord } from "./to-api-key-record.util.js";

describe("toApiKeyRecord", () => {
  it("exposes only credential metadata, even when a subscriber added fields", async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(UserApiKey, WorkspaceApiKey, SystemApiKey),
        fc.array(fc.string({ maxLength: 32 }), { maxLength: 8 }),
        fc.dictionary(
          fc.string({ maxLength: 24 }).map((name) => "internal_" + name),
          fc.string(),
          { minKeys: 1, maxKeys: 5 },
        ),
        (Entity, permissions, extras) => {
          const key = new Entity();
          Object.assign(key, extras, {
            name: "Test",
            key: "hash",
            searchableName: "test",
            permissions: [...permissions],
          });
          const record = toApiKeyRecord(key);
          expect(record).toBeInstanceOf(Entity);
          expect(record.name).toBe("Test");
          expect(record.kind).toBe(key.kind);
          for (const field of Object.keys(extras)) {
            expect(Object.hasOwn(record, field)).toBe(false);
          }
          expect(record.permissions).toEqual(permissions);
          record.permissions.push("edited");
          expect(key.permissions).toEqual(permissions);
        },
      ),
    );
  });

  it("preserves public fields and isolates mutable timestamps across successive copies", () => {
    const actor = ref(User, new User());
    const metadata = {
      id: "id",
      kind: "user" as const,
      name: "name",
      start: "abc",
      prefix: "user_",
      user: actor,
      permissions: ["admin.user:read"],
      createdAt: new Date(1),
      updatedAt: new Date(2),
      lastModifiedAt: new Date(3),
      lastUsedAt: new Date(4),
      expiresAt: new Date(5),
      revokedAt: new Date(6),
      createdByUser: actor,
      lastModifiedByUser: actor,
      revokedByUser: actor,
    };
    const entity = Object.assign(new UserApiKey(), metadata);
    const record = toApiKeyRecord(toApiKeyRecord(entity));
    expect(record).toMatchObject(metadata);
    expect(record.createdBy).toBe(actor);
    expect(record).not.toHaveProperty("member");
    expect(record).not.toHaveProperty("systemAccount");
    record.expiresAt?.setTime(0);
    expect(entity.expiresAt.getTime()).toBe(5);
  });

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
        ...(property === "member" && {
          createdByWorkspaceMember: owner(),
          lastModifiedByWorkspaceMember: owner(),
          revokedByWorkspaceMember: owner(),
        }),
        key: "stored-credential-hash",
        searchableName: "private",
      });
      const ability = new AuthAbility([
        { action: "read", subject: entity, conditions: { id: key.id } },
      ]);
      const snapshot = toApiKeyRecord(key);

      expect(snapshot).toBeInstanceOf(entity);
      expect(snapshot).not.toHaveProperty("key");
      expect(snapshot).not.toHaveProperty("searchableName");
      expect(snapshot).not.toBe(key);
      expect(snapshot.createdBy).toBe(key.createdBy);
      expect(snapshot.lastModifiedBy).toBe(key.lastModifiedBy);
      expect(snapshot.revokedBy).toBe(key.revokedBy);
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
          Object.assign(toApiKeyRecord(key), {
            id: "another-key",
          }),
        ),
      ).toBe(false);
    },
  );
});
