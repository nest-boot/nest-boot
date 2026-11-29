import { Verification } from "./verification.entity.js";

describe("entity defaults", () => {
  it("assigns an ID before persistence and leaves timestamps to the database", () => {
    const entity = new Verification();
    expect(entity.id).toEqual(expect.any(String));
    expect(entity.createdAt).toBeUndefined();
    expect(entity.updatedAt).toBeUndefined();
  });
});
