import assert from "node:assert/strict";

import type { CheckCallback, GeneratedColumnCallback } from "@mikro-orm/core";

import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { createBaseApiKeySchema } from "./create-base-api-key-schema.util.js";

const dummyTable = {
  name: "api_key",
  qualifiedName: "api_key",
  toString: () => "api_key",
};

describe("createBaseApiKeySchema", () => {
  it("rejects a schema without any enabled credential owner", () => {
    expect(() =>
      createBaseApiKeySchema({ user: false, workspace: false, system: false }),
    ).toThrow("An API-key schema requires at least one enabled owner");
  });

  it.each([
    {
      options: undefined,
      expectedOwnerProps: [
        "ownerUser",
        "ownerWorkspaceMember",
        "ownerSystemAccount",
      ],
      expectedActorProps: [
        "createdByUser",
        "lastModifiedByUser",
        "revokedByUser",
        "createdByWorkspaceMember",
        "lastModifiedByWorkspaceMember",
        "revokedByWorkspaceMember",
      ],
      expectedTargets: [User, WorkspaceMember, SystemAccount],
      expectedCheck: `"owner_type" in ('user', 'system_account', 'workspace_member')`,
      hasActorScopeCheck: true,
    },
    {
      options: { user: true, workspace: false, system: false },
      expectedOwnerProps: ["ownerUser"],
      expectedActorProps: [
        "createdByUser",
        "lastModifiedByUser",
        "revokedByUser",
      ],
      expectedTargets: [User],
      expectedCheck: `"owner_type" in ('user')`,
      hasActorScopeCheck: false,
    },
    {
      options: { user: false, workspace: true, system: false },
      expectedOwnerProps: ["ownerWorkspaceMember"],
      expectedActorProps: [
        "createdByWorkspaceMember",
        "lastModifiedByWorkspaceMember",
        "revokedByWorkspaceMember",
      ],
      expectedTargets: [WorkspaceMember],
      expectedCheck: `"owner_type" in ('workspace_member')`,
      hasActorScopeCheck: false,
    },
    {
      options: { user: false, workspace: false, system: true },
      expectedOwnerProps: ["ownerSystemAccount"],
      expectedActorProps: [
        "createdByUser",
        "lastModifiedByUser",
        "revokedByUser",
      ],
      expectedTargets: [SystemAccount],
      expectedCheck: `"owner_type" in ('system_account')`,
      hasActorScopeCheck: false,
    },
  ])(
    "defines generated cascading owner FKs and set-null actor FKs only for enabled scopes (%j)",
    ({
      options,
      expectedOwnerProps,
      expectedActorProps,
      expectedTargets,
      expectedCheck,
      hasActorScopeCheck,
    }) => {
      const schema = createBaseApiKeySchema(options);
      expect(Object.keys(schema.properties)).toEqual([
        "owner",
        ...expectedOwnerProps,
        ...expectedActorProps,
      ]);
      expect(schema.properties.owner.entity()).toEqual(expectedTargets);

      const props = schema.properties as Record<
        string,
        { generated?: unknown }
      >;
      for (const propName of expectedOwnerProps) {
        const prop = props[propName];
        expect(prop).toMatchObject({
          kind: "m:1",
          ref: true,
          hidden: true,
          nullable: true,
          index: true,
          deleteRule: "cascade",
        });
        expect(typeof prop.generated).toBe("function");
      }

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

      expect(schema.meta.checks).toHaveLength(hasActorScopeCheck ? 2 : 1);
      const check = schema.meta.checks[0];
      expect(check.name).toBe("api_key_owner_type_check");
      const evaluateCheck = check.expression as CheckCallback<
        Record<string, string>
      >;
      expect(
        evaluateCheck(
          {
            owner: "owner_type",
            ownerUser: "owner_user_id",
            ownerWorkspaceMember: "owner_workspace_member_id",
            ownerSystemAccount: "owner_system_account_id",
          } as never,
          dummyTable,
        ),
      ).toBe(expectedCheck);
    },
  );

  it("quotes mapped identifiers and adapts to custom naming strategies in generated and check expressions", () => {
    const schema = createBaseApiKeySchema();
    const props = schema.properties as Record<
      string,
      { generated?: GeneratedColumnCallback<Record<string, string>> }
    >;
    const userGen = props.ownerUser.generated;
    const workspaceGen = props.ownerWorkspaceMember.generated;
    const systemGen = props.ownerSystemAccount.generated;
    assert(userGen);
    assert(workspaceGen);
    assert(systemGen);

    expect(
      userGen(
        {
          owner: "owner_type",
          ownerUser: "owner_user_id",
        },
        dummyTable,
      ),
    ).toBe(
      `(case when "owner_type" = 'user' then "owner_id" else null end) stored`,
    );
    expect(
      workspaceGen(
        {
          owner: "ownerType",
          ownerWorkspaceMember: "ownerWorkspaceMember",
        },
        dummyTable,
      ),
    ).toBe(
      `(case when "ownerType" = 'workspace_member' then "owner" else null end) stored`,
    );
    expect(
      systemGen(
        {
          owner: 'custom"owner_type',
          ownerSystemAccount: 'custom"owner_system_account_pk',
        },
        dummyTable,
      ),
    ).toBe(
      `(case when "custom""owner_type" = 'system_account' then "custom""owner_pk" else null end) stored`,
    );

    const actorCheck = schema.meta.checks[1].expression as CheckCallback<
      Record<string, string>
    >;
    expect(
      actorCheck(
        {
          owner: "owner_type",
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
      `("owner_type" = 'workspace_member' and "created_by_user_id" is null and "last_modified_by_user_id" is null and "revoked_by_user_id" is null) or ("owner_type" <> 'workspace_member' and "created_by_workspace_member_id" is null and "last_modified_by_workspace_member_id" is null and "revoked_by_workspace_member_id" is null)`,
    );
  });
});
