import { Collection, MetadataStorage } from "@mikro-orm/core";

import { Workspace } from "./workspace.entity.js";

describe("row-level policies", () => {
  describe("auth entity policies and uniqueness", () => {
    it("scopes workspace updates and permanent deletion to the selected workspace", () => {
      expect(
        Object.values(MetadataStorage.getMetadata()).find(
          (meta) => meta.class === Workspace,
        )?.policies,
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            command: "update",
            roles: ["authenticated"],
            using: expect.any(Function),
            check: expect.any(Function),
          }),
          expect.objectContaining({
            command: "delete",
            roles: ["authenticated"],
            using: expect.any(Function),
          }),
        ]),
      );
    });
    it("allows public workspace reads through row-level security", () => {
      expect(
        Object.values(MetadataStorage.getMetadata()).find(
          (meta) => meta.class === Workspace,
        )?.policies,
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            command: "select",
            using: expect.any(Function),
            roles: ["authenticated", "anonymous"],
          }),
        ]),
      );
    });
  });
});

describe("entity defaults", () => {
  it("assigns an ID before persistence and leaves timestamps to the database", () => {
    const entity = new Workspace();
    expect(entity.id).toEqual(expect.any(String));
    expect(entity.createdAt).toBeUndefined();
    expect(entity.updatedAt).toBeUndefined();
    expect(entity).not.toHaveProperty("deletedAt");
    expect(entity.members).toBeInstanceOf(Collection);
    expect(entity).not.toHaveProperty("features");
  });
});
