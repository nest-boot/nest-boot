import "reflect-metadata";

import { EntityManager } from "@mikro-orm/core";
import { SqlEntityManager } from "@mikro-orm/sql";
import { BaseEntity } from "@nest-boot/database";
import { ObjectType } from "@nest-boot/graphql";
import { RequestContext } from "@nest-boot/request-context";

import { ConnectionBuilder } from "../connection.builder.js";

interface ManagerBook {
  id: string;
  title: string;
}

class ManagerBookEntity extends BaseEntity implements ManagerBook {
  title!: string;
}

describe("generated connection queries", () => {
  it("requires an active request when reading data", async () => {
    const { Connection } = new ConnectionBuilder(ManagerBookEntity).build();
    await expect(Connection.find({ first: 1 })).rejects.toThrow();
    await expect(Connection.count({})).rejects.toThrow();
  });
  it.each(["generated class", "subclass"])(
    "executes a connection query by %s with additional find options",
    async (reference) => {
      const { Connection } = new ConnectionBuilder(ManagerBookEntity)
        .addField({
          field: "title",
          type: "string",
          filterable: true,
          sortable: true,
        })
        .build();
      @ObjectType("ManagerBookEntityConnection")
      class ApplicationConnection extends Connection {}
      const rows = [
        { id: 1, title: "A" },
        { id: 2, title: "B" },
      ];
      const find = vi.fn().mockResolvedValue(rows);
      const entityManager = {
        getMetadata: () => ({ properties: {} }),
        getContext: vi.fn().mockReturnThis(),
        find,
      } as unknown as SqlEntityManager;

      const connection =
        reference === "generated class" ? Connection : ApplicationConnection;
      const result = await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, entityManager);
          return await connection.find(
            {
              first: 1,
              filter: { title: { $eq: "A" } },
            },
            {
              where: { id: { $gt: "0" } },
              disableIdentityMap: true,
              filters: false,
              schema: "tenant",
            },
          );
        },
        { type: "test" },
      );

      expect(find).toHaveBeenNthCalledWith(
        1,
        ManagerBookEntity,
        {
          $and: [{ id: { $gt: "0" } }, { title: { $eq: "A" } }],
        },
        expect.objectContaining({
          disableIdentityMap: true,
          filters: false,
          limit: 2,
          orderBy: [{ id: "DESC" }],
          schema: "tenant",
        }),
      );
      expect(find.mock.calls[0][2]).not.toHaveProperty("where");
      expect(result.edges).toHaveLength(1);
      expect(result.pageInfo.hasNextPage).toBe(true);
      expect(result.pageInfo.hasPreviousPage).toBe(false);
    },
  );
});
