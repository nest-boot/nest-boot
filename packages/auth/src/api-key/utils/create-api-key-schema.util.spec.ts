import type { CheckCallback } from "@mikro-orm/core";

import { createApiKeySchema } from "./create-api-key-schema.util.js";

const dummyTable = {
  name: "api_key",
  qualifiedName: "api_key",
  toString: () => "api_key",
};

describe("createApiKeySchema", () => {
  it("rejects a schema without any enabled credential owner", () => {
    expect(() =>
      createApiKeySchema({ user: false, workspace: false, system: false }),
    ).toThrow("An API-key schema requires at least one enabled owner");
  });

  it.each([
    {
      options: undefined,
      expectedActorProps: [
        "createdByUser",
        "lastModifiedByUser",
        "revokedByUser",
        "createdByWorkspaceMember",
        "lastModifiedByWorkspaceMember",
        "revokedByWorkspaceMember",
      ],
      hasActorScopeCheck: true,
    },
    {
      options: { user: true, workspace: false, system: false },
      expectedActorProps: [
        "createdByUser",
        "lastModifiedByUser",
        "revokedByUser",
      ],
      hasActorScopeCheck: false,
    },
    {
      options: { user: false, workspace: true, system: false },
      expectedActorProps: [
        "createdByWorkspaceMember",
        "lastModifiedByWorkspaceMember",
        "revokedByWorkspaceMember",
      ],
      hasActorScopeCheck: false,
    },
    {
      options: { user: false, workspace: false, system: true },
      expectedActorProps: [
        "createdByUser",
        "lastModifiedByUser",
        "revokedByUser",
      ],
      hasActorScopeCheck: false,
    },
  ])(
    "defines set-null actor FKs only for enabled scopes (%j)",
    ({ options, expectedActorProps, hasActorScopeCheck }) => {
      const schema = createApiKeySchema(options);
      expect(
        Object.keys(schema.properties).filter(
          (name) =>
            name.endsWith("ByUser") || name.endsWith("ByWorkspaceMember"),
        ),
      ).toEqual(expectedActorProps);
      const props = schema.properties as Record<
        string,
        { generated?: unknown }
      >;
      for (const propName of expectedActorProps) {
        const prop = props[propName];
        expect(prop).toMatchObject({
          kind: "m:1",
          ref: true,
          hidden: true,
          nullable: true,
          index: true,
          deleteRule: "set null",
        });
        expect(prop.generated).toBeUndefined();
      }

      expect(schema.meta.checks).toHaveLength(hasActorScopeCheck ? 4 : 3);
    },
  );

  it("quotes mapped identifiers and limits the owner check to enabled subtypes", () => {
    const schema = createApiKeySchema({
      user: false,
      workspace: true,
      system: false,
    });
    const check = schema.meta.checks.find(
      (check) => check.name === "api_key_owner_check",
    )?.expression as CheckCallback<Record<string, string>>;
    expect(
      check({ kind: "kind", member: 'fk"member' } as never, dummyTable),
    ).toBe(
      `num_nonnulls("fk""member") = 1 and (("kind" = 'workspace_member' and "fk""member" is not null))`,
    );
  });

  it("limits audit relations to the proper scope", () => {
    const schema = createApiKeySchema();
    const actorCheck = schema.meta.checks.find(
      (check) => check.name === "api_key_actor_scope_check",
    )?.expression as CheckCallback<Record<string, string>>;
    expect(
      actorCheck(
        {
          kind: "kind",
          createdByUser: "created_by_user_id",
          lastModifiedByUser: "last_modified_by_user_id",
          revokedByUser: "revoked_by_user_id",
          createdByWorkspaceMember: "created_by_workspace_member_id",
          lastModifiedByWorkspaceMember: "last_modified_by_workspace_member_id",
          revokedByWorkspaceMember: "revoked_by_workspace_member_id",
        } as never,
        dummyTable,
      ),
    ).toBe(
      `("kind" = 'workspace_member' and "created_by_user_id" is null and "last_modified_by_user_id" is null and "revoked_by_user_id" is null) or ("kind" <> 'workspace_member' and "created_by_workspace_member_id" is null and "last_modified_by_workspace_member_id" is null and "revoked_by_workspace_member_id" is null)`,
    );
  });
});
