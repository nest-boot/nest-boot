import { MetadataStorage } from "@mikro-orm/core";

import { Session } from "./session.entity.js";
import { User } from "./user.entity.js";

describe("entity metadata", () => {
  describe("built-in auth entity field ownership", () => {
    it.each([
      [Session, "user", User, { ref: true, deleteRule: "cascade" }],
      [
        Session,
        "impersonatedBy",
        User,
        { nullable: true, deleteRule: "cascade" },
      ],
    ] as const)(
      "%s.%s targets the built-in class",
      (entity, field, target, options) => {
        const metadata = Object.values(MetadataStorage.getMetadata());
        const property = Object.values(
          metadata.find((meta) => meta.class === entity)?.properties ?? {},
        ).find((property) => property.name === field);
        expect(property).toMatchObject(options);
        expect(property?.cascade ?? []).not.toContain("remove");
        if (typeof property?.entity !== "function") {
          throw new Error("Missing class relation");
        }
        expect(property.entity()).toBe(target);
      },
    );
  });
});

describe("entity defaults", () => {
  it("assigns an ID before persistence and leaves timestamps to the database", () => {
    const entity = new Session();
    expect(entity.id).toEqual(expect.any(String));
    expect(entity.createdAt).toBeUndefined();
    expect(entity.updatedAt).toBeUndefined();
  });
});
