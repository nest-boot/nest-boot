import { MetadataStorage, t } from "@mikro-orm/core";

import { WorkspaceMember } from "./workspace-member.entity.js";

describe("row-level policies", () => {
  describe("auth entity policies and uniqueness", () => {
    it("combines own-membership reads with workspace isolation", () => {
      const policies = Object.values(MetadataStorage.getMetadata()).find(
        (meta) => meta.class === WorkspaceMember,
      )?.policies;
      expect(policies).toHaveLength(2);
      expect(policies).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            command: "select",
            roles: ["authenticated"],
            using: expect.any(Function),
          }),
          expect.objectContaining({
            command: "all",
            roles: ["authenticated"],
            using: expect.any(Function),
            check: expect.any(Function),
          }),
        ]),
      );
    });
    it("requires unique membership identities, not contact emails", () => {
      const uniques = Object.values(MetadataStorage.getMetadata()).find(
        (meta) => meta.class === WorkspaceMember,
      )?.uniques;
      expect(uniques).toEqual([
        expect.objectContaining({ properties: ["user", "workspace"] }),
      ]);
    });
  });
});

describe("entity metadata", () => {
  describe("auth entities", () => {
    it("persists workspace-visible member profile fields", () => {
      const properties = (entity: object) =>
        Object.values(MetadataStorage.getMetadata()).find(
          (meta) => meta.class === entity,
        )?.properties;
      expect(properties(WorkspaceMember)?.name).toMatchObject({
        name: "name",
      });
      expect(properties(WorkspaceMember)?.email).toMatchObject({
        name: "email",
        nullable: true,
      });
    });
  });
});

describe("entity defaults", () => {
  it("assigns an ID before persistence and leaves generated columns and timestamps to the database", () => {
    const entity = new WorkspaceMember();
    expect(entity.id).toEqual(expect.any(String));
    expect(entity.createdAt).toBeUndefined();
    expect(entity.updatedAt).toBeUndefined();
    expect(entity.permissions).toEqual([]);
    expect(entity.roles).toEqual(["member"]);
    expect(entity.status).toBe("ACTIVE");
    expect(entity.email).toBeNull();
    expect(entity.type).toBeUndefined();
  });

  it("declares type as a PostgreSQL generated column with an onCreate initializer and no manual check constraint", () => {
    const metadata = Object.values(MetadataStorage.getMetadata()).find(
      (meta) => meta.class === WorkspaceMember,
    );
    const typeProp = Object.values(metadata?.properties ?? {}).find(
      (property) => property.name === "type",
    );
    expect(typeof typeProp?.generated).toBe("function");
    expect(
      (typeProp?.generated as (columns: Record<string, string>) => string)({
        user: "user_id",
      }),
    ).toBe(
      `(case when "user_id" is null then 'SERVICE_ACCOUNT' else 'USER' end) stored`,
    );
    expect(
      typeProp?.onCreate?.(
        Object.assign(new WorkspaceMember(), { user: null }),
        {} as never,
      ),
    ).toBe("SERVICE_ACCOUNT");
    expect(
      typeProp?.onCreate?.(
        Object.assign(new WorkspaceMember(), {
          user: { id: "user-1" } as WorkspaceMember["user"],
        }),
        {} as never,
      ),
    ).toBe("USER");
    expect(metadata?.checks ?? []).toEqual([]);
  });

  it("keeps role and permission columns as arrays, independent of GraphQL enums", () => {
    const metadata = Object.values(MetadataStorage.getMetadata()).find(
      (meta) => meta.class === WorkspaceMember,
    );
    for (const field of ["roles", "permissions"]) {
      expect(
        Object.values(metadata?.properties ?? {}).find(
          (property) => property.name === field,
        )?.type,
      ).toBe(t.array);
    }
  });
});
