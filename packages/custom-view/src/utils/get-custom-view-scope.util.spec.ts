import { User, WorkspaceMember } from "@nest-boot/auth";
import { BaseEntity, mixinTenant } from "@nest-boot/database";

import { CustomViewScope } from "../decorators/custom-view-scope.decorator.js";
import { getCustomViewScope } from "./get-custom-view-scope.util.js";

describe("getCustomViewScope", () => {
  class Resource {}

  @CustomViewScope("user")
  class Personal extends Resource {}

  @CustomViewScope("user")
  class PersonalList extends Personal {}

  @CustomViewScope("workspace")
  class Mixed extends Personal {}

  it("inherits ownership and accepts repeated declarations of the same scope", () => {
    expect(getCustomViewScope(Resource)).toBeUndefined();
    expect(getCustomViewScope(PersonalList)).toBe("user");
    expect(getCustomViewScope(class extends Personal {})).toBe("user");
  });

  it("maps a user owner to personal scope and leaves member ownership to the caller", () => {
    class PersonalAsset extends mixinTenant(BaseEntity, {
      property: { entity: () => User, name: "owner" },
    }) {}
    class MemberAsset extends mixinTenant(BaseEntity, {
      property: { entity: () => WorkspaceMember, name: "owner" },
    }) {}
    @CustomViewScope("workspace")
    class Conflicting extends PersonalAsset {}

    expect(getCustomViewScope(PersonalAsset)).toBe("user");
    expect(getCustomViewScope(MemberAsset)).toBeUndefined();
    expect(() => getCustomViewScope(Conflicting)).toThrow(
      /Ambiguous resource ownership/,
    );
  });

  it("rejects conflicting inherited scopes", () => {
    expect(() => getCustomViewScope(Mixed)).toThrow(
      /Ambiguous resource ownership/,
    );
  });
});
