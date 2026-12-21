import { Session } from "./session.entity.js";

describe("entity defaults", () => {
  it("defers the ID to onCreate and leaves timestamps to the database", () => {
    const entity = new Session();
    expect(entity.id).toBeUndefined();
    expect(entity.createdAt).toBeUndefined();
    expect(entity.updatedAt).toBeUndefined();
  });
});
