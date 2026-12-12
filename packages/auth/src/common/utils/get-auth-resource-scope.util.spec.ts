import {
  BaseEntity,
  getResourceOwnerType,
  mixinTenant,
} from "@nest-boot/database";

import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { AuthResourceScope } from "../decorators/auth-resource-scope.decorator.js";
import { getAuthResourceScope } from "./get-auth-resource-scope.util.js";

describe("getAuthResourceScope", () => {
  class Resource {}

  @AuthResourceScope("user")
  class Personal extends Resource {}

  @AuthResourceScope("user")
  class PersonalList extends Personal {}

  @AuthResourceScope("workspace")
  class Mixed extends Personal {}

  it("inherits ownership and accepts repeated declarations of the same scope", () => {
    expect(getAuthResourceScope(Resource)).toBeUndefined();
    expect(getAuthResourceScope(PersonalList)).toBe("user");
    expect(getAuthResourceScope(class extends Personal {})).toBe("user");
  });

  it("maps a user owner to personal scope and leaves member ownership to the caller", () => {
    class PersonalAsset extends mixinTenant(BaseEntity, {
      property: { entity: () => User, name: "owner" },
    }) {}
    class MemberAsset extends mixinTenant(BaseEntity, {
      property: { entity: () => WorkspaceMember, name: "owner" },
    }) {}
    @AuthResourceScope("workspace")
    class Conflicting extends PersonalAsset {}

    expect(getAuthResourceScope(PersonalAsset)).toBe("user");
    expect(getResourceOwnerType(MemberAsset)).toBe(WorkspaceMember);
    expect(getAuthResourceScope(MemberAsset)).toBeUndefined();
    expect(() => getAuthResourceScope(Conflicting)).toThrow(
      /Ambiguous resource ownership/,
    );
  });

  it("rejects conflicting inherited scopes", () => {
    expect(() => getAuthResourceScope(Mixed)).toThrow(
      /Ambiguous resource ownership/,
    );
  });
});
