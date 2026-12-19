import "reflect-metadata";

import { BaseEntity } from "@nest-boot/database";
import {
  type FieldComplexityEstimatorArgs,
  getFieldsAndDecoratorForType,
} from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import * as fc from "fast-check";
import {
  GraphQLInt,
  GraphQLNonNull,
  GraphQLObjectType,
  isEnumType,
  Kind,
} from "graphql";
import { expectTypeOf } from "vitest";

import { ConnectionBuilder } from "./connection.builder.js";
import { GRAPHQL_CONNECTION_METADATA } from "./graphql-connection.constants.js";
import type {
  ConnectionFieldOptions,
  ConnectionMetadata,
  ConnectionResult,
} from "./interfaces/index.js";
import { PageInfo } from "./objects/index.js";
import { countComplexity } from "./utils/count-complexity.util.js";
import { createConnectionComplexity } from "./utils/create-connection-complexity.util.js";
import { createOrder } from "./utils/create-order.util.js";
import { getConnectionMetadata } from "./utils/get-connection-metadata.util.js";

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

  it("prices normalized filters during reservation and settlement", () => {
    class CostBook extends BaseEntity {
      title!: string;
    }

    const { Connection, Filter } = new ConnectionBuilder(CostBook)
      .addField({ field: "title", type: "string", filterable: true })
      .addField({ field: "id", type: "string", sortable: true })
      .build();
    const estimate = createConnectionComplexity(
      getConnectionMetadata(Connection),
    );
    type Context = FieldComplexityEstimatorArgs<ConnectionResult<CostBook>>;
    const cost = (
      args: Record<string, unknown>,
      resolved?: Context["resolved"],
    ) =>
      estimate({
        args,
        childComplexity: 1,
        resolved,
      } as Context);

    expect(cost({ first: 10 })).toBe(22);
    expect(
      cost({
        first: 10,
        query: "title:book",
        filter: { title: { $ne: "other" } },
      }),
    ).toBe(25);
    expect(
      cost({ last: 10, filter: { $or: [{ title: "a" }, { title: "b" }] } }),
    ).toBe(25);
    expect(
      cost({ first: 10, filter: { title: { $in: ["a", "b", "c"] } } }),
    ).toBe(25);
    expect(
      cost({
        first: 10,
        query: "title:",
        filter: { title: { $ne: "other" } },
      }),
    ).toBe(23);
    expect(
      cost({ first: 10, filter: { title: "book" } }, { result: null }),
    ).toBe(3);
    expect(cost({})).toBe(0);
    for (const filterType of [Filter, new GraphQLNonNull(Filter)]) {
      const queryType = new GraphQLObjectType({
        name: "CountCostQuery",
        fields: {
          booksCount: {
            type: GraphQLInt,
            args: { filter: { type: filterType } },
          },
        },
      });
      expect(
        countComplexity({
          args: { query: "title:book", filter: { title: { $ne: "other" } } },
          childComplexity: 5,
          field: queryType.getFields().booksCount,
          type: queryType,
        }),
      ).toBe(13);
    }
    expect(cost({ last: 1, after: "cursor" })).toBe(0);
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
        sortable: true,
      })
      .addField({
        field: "published_at",
        replacement: "publishedAt",
        type: "date",
        filterable: false,
        sortable: true,
      })
      .build();

    expect(result.BuilderBookEntityConnection).toBe(result.Connection);
    expect(result.BuilderBookEntityConnectionArgs).toBe(result.ConnectionArgs);
    expect(result.BuilderBookEntityEdge).toBe(result.Edge);
    expect(result.BuilderBookEntityFilter).toBe(result.Filter);
    expect(result.BuilderBookEntityOrder).toBe(result.Order);
    expect(result.BuilderBookEntityOrderField).toBe(result.OrderField);
    expect(result.OrderField).toEqual({
      ID: "id",
      TITLE: "title",
      AUTHOR_NAME: "author.name",
      PUBLISHED_AT: "publishedAt",
    });

    const metadata = Reflect.getMetadata(
      GRAPHQL_CONNECTION_METADATA,
      result.Connection,
    ) as ConnectionMetadata<BuilderBook>;

    expect(metadata.entityClass).toBe(BuilderBookEntity);
    expect([...metadata.fieldOptionsMap.keys()]).toEqual([
      "title",
      "author_name",
      "published_at",
    ]);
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
      type: "date",
      sortable: true,
    })
    .build();
  expect(result.OrderField).toEqual({ CREATED_AT: "createdAt" });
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
      calendarDate: true,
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
      type: "date",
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

it("round-trips exactly the sortable fields and their replacement paths", async () => {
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
        const replacement = replace ? `record.prop${id}` : undefined;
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
