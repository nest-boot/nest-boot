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

  it("rejects conflicting inherited scopes", () => {
    expect(() => getAuthResourceScope(Mixed)).toThrow(
      /Ambiguous resource ownership/,
    );
  });
});
