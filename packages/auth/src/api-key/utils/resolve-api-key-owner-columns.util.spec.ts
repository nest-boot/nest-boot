import { resolveApiKeyOwnerColumns } from "./resolve-api-key-owner-columns.util.js";

describe("resolveApiKeyOwnerColumns", () => {
  it("derives mapped ownerType and ownerId across snake_case, camelCase, PascalCase, UPPER_CASE, and fallback", () => {
    expect(
      resolveApiKeyOwnerColumns({
        owner: "owner_type",
        ownerUser: "owner_user_id",
      }),
    ).toEqual({
      ownerType: "owner_type",
      ownerId: "owner_id",
    });

    expect(
      resolveApiKeyOwnerColumns({
        owner: "ownerType",
        ownerWorkspaceMember: "ownerWorkspaceMemberId",
      }),
    ).toEqual({
      ownerType: "ownerType",
      ownerId: "ownerId",
    });

    expect(
      resolveApiKeyOwnerColumns({
        owner: "ColOwnerType",
        ownerSystemAccount: "ColOwnerSystemAccountId",
      }),
    ).toEqual({
      ownerType: "ColOwnerType",
      ownerId: "ColOwnerId",
    });

    expect(
      resolveApiKeyOwnerColumns({
        owner: "COL_OWNER_TYPE",
        ownerUser: "COL_OWNER_USER_ID",
      }),
    ).toEqual({
      ownerType: "COL_OWNER_TYPE",
      ownerId: "COL_OWNER_ID",
    });

    expect(resolveApiKeyOwnerColumns({})).toEqual({
      ownerType: "owner_type",
      ownerId: "owner_id",
    });

    expect(
      resolveApiKeyOwnerColumns({
        owner: "custom_type",
        ownerUser: "unrecognized_fk",
      }),
    ).toEqual({
      ownerType: "custom_type",
      ownerId: "owner_id",
    });
  });
});
