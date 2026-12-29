import "reflect-metadata";

import { raw } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";
import { getFieldsAndDecoratorForType } from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import * as fc from "fast-check";
import { GraphQLNonNull, isEnumType, Kind } from "graphql";
import { expectTypeOf } from "vitest";

import { ConnectionBuilder } from "./connection.builder.js";
import type { ConnectionFieldOptions } from "./interfaces/index.js";
import { PageInfo } from "./objects/index.js";
import { countCost } from "./utils/count-cost.util.js";
import { createOrder } from "./utils/create-order.util.js";
import { estimateConnectionFilterCost } from "./utils/estimate-connection-filter-cost.util.js";
import { getConnectionMetadata } from "./utils/get-connection-metadata.util.js";
import { parseConnectionQuery } from "./utils/parse-connection-query.util.js";

interface BuilderBook {
  id: string;
  title: string;
  searchableTitle: string;
  author: {
    name: string;
  };
  publishedAt: Date;
}

class BuilderBookEntity extends BaseEntity implements BuilderBook {
  title!: string;

  searchableTitle!: string;

  author!: { name: string };

  publishedAt!: Date;
}

/**
 * Returns field names after evaluating their lazy type functions.
 * @param type - GraphQL model to inspect.
 * @returns Declared field names.
 */
function fieldNamesAndInvokeTypeFns(type: Type) {
  return getFieldsAndDecoratorForType(type).fields.map((field) => {
    field.typeFn();
    return field.name;
  });
}

describe("ConnectionBuilder", () => {
  it("requires a BaseEntity constructor", () => {
    type ConnectionEntity = ConstructorParameters<typeof ConnectionBuilder>[0];
    expectTypeOf<typeof BuilderBookEntity>().toExtend<ConnectionEntity>();
    class LegacyBook {
      id!: string;
    }
    expectTypeOf(LegacyBook).not.toExtend<ConnectionEntity>();
  });

  it("filters by ID without including it in keyword searches", () => {
    const { Connection, Filter } = new ConnectionBuilder(BuilderBookEntity)
      .addField({ field: "title", type: "string", searchable: true })
      .build();
    const metadata = getConnectionMetadata(Connection);
    const selection = { id: { $in: ["a", "b"] } };
    expect(Filter.coerceInputValue(selection)).toEqual(selection);
    expect(parseConnectionQuery("book", metadata)).toEqual({ title: "book" });
  });

  it("can disable ID filtering without hiding the ID order", () => {
    const { Connection, Filter, OrderField } = new ConnectionBuilder(
      BuilderBookEntity,
    )
      .addField({ field: "id", type: "string", filterable: false })
      .build();
    expect(OrderField).toEqual({ ID: "id" });
    expect(() => Filter.coerceInputValue({ id: "a" })).toThrow();
    expect(() =>
      parseConnectionQuery("id:a", getConnectionMetadata(Connection)),
    ).toThrow(
      expect.objectContaining({ extensions: { code: "BAD_USER_INPUT" } }),
    );
  });

  it("prices normalized filters during reservation and settlement", () => {
    class CostBook extends BaseEntity {
      title!: string;
    }

    const { Connection, Filter } = new ConnectionBuilder(CostBook)
      .addField({ field: "title", type: "string", filterable: true })
      .build();
    const metadata = getConnectionMetadata(Connection);
    const cost = (args: Record<string, unknown>) =>
      estimateConnectionFilterCost(args, metadata);
    expect(cost({ first: 10 })).toBe(0);
    expect(
      cost({
        first: 10,
        query: "title:book",
        filter: { title: { $ne: "other" } },
      }),
    ).toBe(3);
    expect(
      cost({ last: 10, filter: { $or: [{ title: "a" }, { title: "b" }] } }),
    ).toBe(3);
    expect(
      cost({ first: 10, filter: { title: { $in: ["a", "b", "c"] } } }),
    ).toBe(3);
    expect(
      cost({
        first: 10,
        query: "title:",
        filter: { title: { $ne: "other" } },
      }),
    ).toBe(1);
    for (const type of [Filter, new GraphQLNonNull(Filter)]) {
      const price = countCost(type);
      assert(typeof price === "function");
      expect(
        price({ query: "title:book", filter: { title: { $ne: "other" } } }),
      ).toBe(13);
    }
  });

  it("charges SQL expressions like named fields for both query and filter", async () => {
    const { Connection, Filter } = new ConnectionBuilder(BuilderBookEntity)
      .addField({
        field: "lower_title",
        type: "string",
        replacement: ({ operator, value }) => ({
          [raw((alias) => `lower(${alias}.title)`)]: { [operator]: value },
        }),
      })
      .build();
    const metadata = getConnectionMetadata(Connection);
    expect(
      estimateConnectionFilterCost({ query: "lower_title:book" }, metadata),
    ).toBe(1);
    const nested = Filter.coerceInputValue({
      $and: [
        { $not: { lower_title: { $in: ["a", null] } } },
        { lower_title: "b" },
      ],
    });
    // Two logical groups, two list entries (including null), and one equality.
    expect(estimateConnectionFilterCost({ filter: nested }, metadata)).toBe(5);
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 50 }), (n) => {
        const values = Array.from({ length: n }, (_, i) => String(i));
        const filter = Filter.coerceInputValue({
          lower_title: { $in: values },
        });
        expect(estimateConnectionFilterCost({ filter }, metadata)).toBe(n);
      }),
    );
  });

  it("builds connection types with ordering metadata and filter parsing", () => {
    const result = new ConnectionBuilder(BuilderBookEntity, {
      filter: {
        maxDepth: 2,
        maxConditions: 20,
        maxOrBranches: 5,
        maxArrayLength: 100,
      },
    })
      .addField({
        field: "title",
        type: "string",
        filterable: true,
        sortable: true,
        searchable: true,
        fulltext: "searchableTitle",
      })
      .addField({
        field: "author_name",
        type: "string",
        replacement: "author.name",
        filterable: true,
      })
      .addField({
        field: "published_at",
        replacement: "publishedAt",
        type: "datetime",
        filterable: false,
        sortable: true,
      })
      .build();

    expect(result.BuilderBookEntityConnection).toBe(result.Connection);
    expect(result.BuilderBookEntityConnectionArgs).toBe(result.ConnectionArgs);
    expect(result.BuilderBookEntityBulkArgs).toBe(result.BulkArgs);
    expect(result.BuilderBookEntityEdge).toBe(result.Edge);
    expect(result.BuilderBookEntityFilter).toBe(result.Filter);
    expect(result.BuilderBookEntityOrder).toBe(result.Order);
    expect(result.BuilderBookEntityOrderField).toBe(result.OrderField);
    expect(result.OrderField).toEqual({
      ID: "id",
      TITLE: "title",
      PUBLISHED_AT: "publishedAt",
    });

    expect(getConnectionMetadata(result.Connection).entityClass).toBe(
      BuilderBookEntity,
    );
    expect(
      result.filterQuerySchema.parse({
        title: { $fulltext: "你好世界 HELLO!" },
      }),
    ).toEqual({
      searchableTitle: { $fulltext: "你好 世界 hello" },
    });
    expect(
      result.Filter.coerceInputValue(
        JSON.stringify({ author_name: { $eq: "Ada" } }),
      ),
    ).toEqual({
      author: { name: { $eq: "Ada" } },
    });
    expect(
      result.Filter.coerceInputLiteral?.({
        kind: Kind.OBJECT,
        fields: [
          {
            kind: Kind.OBJECT_FIELD,
            name: { kind: Kind.NAME, value: "title" },
            value: {
              kind: Kind.OBJECT,
              fields: [
                {
                  kind: Kind.OBJECT_FIELD,
                  name: { kind: Kind.NAME, value: "$eq" },
                  value: { kind: Kind.STRING, value: "GraphQL" },
                },
              ],
            },
          },
        ],
      }),
    ).toEqual({
      title: { $eq: "GraphQL" },
    });

    expect(fieldNamesAndInvokeTypeFns(result.Connection)).toEqual([
      "edges",
      "pageInfo",
    ]);
    expect(fieldNamesAndInvokeTypeFns(result.Edge)).toEqual(["node", "cursor"]);
    expect(fieldNamesAndInvokeTypeFns(PageInfo)).toEqual([
      "hasNextPage",
      "hasPreviousPage",
      "startCursor",
      "endCursor",
    ]);
    expect(fieldNamesAndInvokeTypeFns(result.ConnectionArgs)).toEqual([
      "query",
      "filter",
      "first",
      "last",
      "after",
      "before",
      "orderBy",
    ]);
    expect(fieldNamesAndInvokeTypeFns(result.CountArgs)).toEqual([
      "query",
      "filter",
    ]);
    expect(result.BulkArgs).not.toBe(result.CountArgs);
    expect(fieldNamesAndInvokeTypeFns(result.BulkArgs)).toEqual([
      "query",
      "filter",
    ]);
    expect(fieldNamesAndInvokeTypeFns(result.Order)).toEqual([
      "field",
      "direction",
    ]);
  });
});

it("can exclude ID from public sorting while preserving another sortable field", () => {
  class Timeline extends BaseEntity {}
  const result = new ConnectionBuilder(Timeline)
    .addField({ field: "id", type: "string", sortable: false })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      type: "datetime",
      sortable: true,
    })
    .build();
  expect(result.OrderField).toEqual({ CREATED_AT: "createdAt" });
  expect(result.Filter.coerceInputValue({ id: "a" })).toEqual({ id: "a" });
});

it("excludes filter callbacks from the generated sort enum", () => {
  const { OrderField } = createOrder<BuilderBook>(
    "Book",
    new Map([
      [
        "label",
        {
          field: "label",
          type: "string",
          sortable: true,
          replacement: () => ({ title: "book" }),
        },
      ],
    ]),
  );
  expect(OrderField).toEqual({ ID: "id" });
});

it("preserves calendar dates for equality and range filters", () => {
  class Deadline extends BaseEntity {
    dueDate!: string;
  }
  const { filterQuerySchema, OrderField } = new ConnectionBuilder(Deadline)
    .addField({
      field: "due_date",
      replacement: "dueDate",
      type: "date",
      sortable: true,
    })
    .build();
  expect(filterQuerySchema.parse({ due_date: "2027-03-14" })).toEqual({
    dueDate: "2027-03-14",
  });
  expect(
    filterQuerySchema.parse({
      due_date: { $between: ["2027-03-14", "2027-03-15"] },
    }),
  ).toEqual({
    dueDate: { $gte: "2027-03-14", $lte: "2027-03-15" },
  });
  expect(OrderField).toMatchObject({ DUE_DATE: "dueDate" });
});

const getOrderField = (order: Type) => {
  const field = getFieldsAndDecoratorForType(order).fields.find(
    ({ name }) => name === "field",
  );
  const type = field?.typeFn();
  assert(isEnumType(type));
  return type;
};

it("isolates same-name order enums and parses replacements for each connection", () => {
  class Report extends BaseEntity {}
  const byDate = new ConnectionBuilder(Report)
    .addField({ field: "id", type: "string", sortable: false })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      type: "datetime",
      sortable: true,
    })
    .build();
  const byId = new ConnectionBuilder(Report).build();

  const date = getOrderField(byDate.Order);
  const id = getOrderField(byId.Order);
  expect(date.name).toBe(id.name);
  expect(date.coerceInputValue("CREATED_AT")).toBe("createdAt");
  expect(date.getValue("ID")).toBeUndefined();
  expect(id.coerceInputValue("ID")).toBe("id");
  expect(id.getValue("CREATED_AT")).toBeUndefined();
});

it("rejects a dynamic nested order path before publishing the schema", () => {
  const field = {
    field: "author_name",
    replacement: "author.name",
    type: "string",
    sortable: true,
  };
  expect(() =>
    new ConnectionBuilder(BuilderBookEntity).addField(field as never).build(),
  ).toThrow(
    'Cannot sort by "author.name". Use a scalar field on the entity or remove sortable: true.',
  );
});

it("round-trips exactly the sortable fields and their scalar replacements", async () => {
  const fields = fc.uniqueArray(
    fc.record({
      id: fc.integer({ min: 1, max: 12 }),
      sortable: fc.boolean(),
      replace: fc.boolean(),
    }),
    { selector: ({ id }) => id, maxLength: 8 },
  );
  await fc.assert(
    fc.property(fields, (entries) => {
      const options = new Map<string, ConnectionFieldOptions<BuilderBook>>();
      const expected: Record<string, string> = { ID: "id" };
      for (const { id, sortable, replace } of entries) {
        const field = `field_${id}`;
        const replacement = replace ? `prop${id}` : undefined;
        options.set(field, { field, type: "string", sortable, replacement });
        if (sortable) {
          expected[`FIELD_${id}`] = replacement ?? field;
        }
      }
      const { Order, OrderField } = createOrder("Report", options);
      const type = getOrderField(Order);
      expect(OrderField).toEqual(expected);
      expect(type.getValues()).toHaveLength(Object.keys(expected).length);
      for (const [key, value] of Object.entries(expected)) {
        expect(type.coerceInputValue(key)).toBe(value);
        expect(type.coerceOutputValue(value)).toBe(key);
      }
    }),
  );
});

it("uses the last declaration of each public sort key", async () => {
  const declarations = fc.array(
    fc.record({
      field: fc.constantFrom("id", "title", "last_activity"),
      sortable: fc.option(fc.boolean(), { nil: undefined }),
    }),
  );
  await fc.assert(
    fc.property(declarations, (fields) => {
      const builder = new ConnectionBuilder(BuilderBookEntity);
      for (const { field, sortable } of fields) {
        if (field === "last_activity") {
          builder.addField({
            field,
            replacement: "publishedAt",
            type: "datetime",
            sortable,
          });
        } else {
          builder.addField({ field, type: "string", sortable });
        }
      }
      const last = (name: string) =>
        fields.findLast(({ field }) => field === name)?.sortable;
      const { Order, OrderField } = builder.build();
      const expected = {
        ...(last("id") !== false && { ID: "id" }),
        ...(last("title") && { TITLE: "title" }),
        ...(last("last_activity") && { LAST_ACTIVITY: "publishedAt" }),
      };
      expect(OrderField).toEqual(expected);
      const values = getOrderField(Order).getValues();
      expect(
        Object.fromEntries(values.map(({ name, value }) => [name, value])),
      ).toEqual(expected);
    }),
  );
});
