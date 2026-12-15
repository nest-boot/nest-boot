import { Account } from "./account.entity.js";

describe("entity defaults", () => {
  it("assigns an ID before persistence and leaves timestamps to the database", () => {
    const entity = new Account();
    expect(entity.id).toEqual(expect.any(String));
    expect(entity.createdAt).toBeUndefined();
    expect(entity.updatedAt).toBeUndefined();
  });

  describe("auth entities", () => {
    it.each([
      [undefined, []],
      ["", []],
      ["openid", ["openid"]],
      ["openid,profile,email", ["openid", "profile", "email"]],
      ["openid profile\temail", ["openid", "profile", "email"]],
      [" , openid, profile\nemail ,, ", ["openid", "profile", "email"]],
    ] as const)("parses persisted OAuth scopes %j", (scope, expected) => {
      const account = Object.assign(new Account(), { scope });
      expect(account.scopes).toEqual(expected);
    });
  });
});
