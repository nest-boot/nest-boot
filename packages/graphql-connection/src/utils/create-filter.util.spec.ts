import {
  graphql,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString,
  Kind,
} from "graphql";

import type { ConnectionFieldOptions } from "../interfaces/index.js";
import { createFilter } from "./create-filter.util.js";
import { getConnectionFilterInput } from "./get-connection-filter-input.util.js";

interface Book {
  title: string;
  searchableTitle: string;
  rating: number;
  published: boolean;
}

describe("createFilter", () => {
  it.each(["date", "datetime"] as const)(
    "rejects a %s array when constructing the filter scalar",
    (type) => {
      const fields = new Map<string, ConnectionFieldOptions<Book>>([
        ["times", { field: "times", type, array: true }],
      ]);
      expect(() => createFilter("Book", fields)).toThrow(
        `Field "times" of type "${type}" must be scalar`,
      );
    },
  );

  it("omits the supported fields list when no fields can be filtered", () => {
    const { Filter } = createFilter<Book>("Book", new Map());

    expect(Filter.description).toBe(
      "A filter for Book that accepts MongoDB query syntax.",
    );
  });

  it("tokenizes full-text input, maps configured fulltext paths, and preserves non-fulltext operators across parsers", () => {
    const fields = new Map<string, ConnectionFieldOptions<Book>>([
      [
        "title",
        { field: "title", type: "string", fulltext: "searchableTitle" },
      ],
    ]);
    const { Filter, filterQuerySchema } = createFilter("BookTokenized", fields);
    expect(Filter.description).toContain("\nSupported fields: title");

    const input = {
      title: { $eq: "Original TITLE!", $fulltext: "你好世界 HELLO!" },
    };
    const expected = {
      title: { $eq: "Original TITLE!" },
      searchableTitle: { $fulltext: "你好 世界 hello" },
    };

    expect(filterQuerySchema.parse(input)).toEqual(expected);
    const coerced = Filter.coerceInputValue(input);
    expect(coerced).toEqual(expected);
    expect(getConnectionFilterInput(coerced)).toEqual(input);
    expect(getConnectionFilterInput(coerced)).not.toBe(input);
    expect(() => getConnectionFilterInput({ ...coerced })).toThrow(TypeError);
    expect(getConnectionFilterInput(null)).toBeNull();
    expect(getConnectionFilterInput(undefined)).toBeUndefined();
    expect(Filter.coerceInputValue(JSON.stringify(input))).toEqual(expected);
    expect(
      Filter.coerceInputLiteral?.({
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
                  name: { kind: Kind.NAME, value: "$fulltext" },
                  value: { kind: Kind.STRING, value: "你好世界 HELLO!" },
                },
              ],
            },
          },
        ],
      }),
    ).toEqual({ searchableTitle: { $fulltext: "你好 世界 hello" } });
    expect(input.title.$fulltext).toBe("你好世界 HELLO!");
  });

  it("tokenizes direct full-text fields within logical groups and preserves tokenless conditions", () => {
    const fields = new Map<string, ConnectionFieldOptions<Book>>([
      ["title", { field: "title", type: "string", fulltext: true }],
    ]);
    const { filterQuerySchema } = createFilter("BookFullTextGroups", fields);
    expect(
      filterQuerySchema.parse({
        $or: [
          { title: { $fulltext: "你好世界" } },
          { $not: { title: { $fulltext: "GOODBYE!" } } },
        ],
      }),
    ).toEqual({
      $or: [
        { title: { $fulltext: "你好 世界" } },
        { $not: { title: { $fulltext: "goodbye" } } },
      ],
    });
    expect(filterQuerySchema.parse({ title: { $fulltext: "!!!  " } })).toEqual({
      title: { $fulltext: "" },
    });
  });

  it("passes tokenized full-text input to replacement callbacks", () => {
    const fields = new Map<string, ConnectionFieldOptions<Book>>([
      [
        "title",
        {
          field: "title",
          type: "string",
          fulltext: true,
          replacement: ({ operator, value }) => ({
            searchableTitle: { [operator]: value },
          }),
        },
      ],
    ]);
    const { filterQuerySchema } = createFilter("BookFullTextCallback", fields);
    expect(
      filterQuerySchema.parse({ title: { $fulltext: "你好世界 HELLO!" } }),
    ).toEqual({
      searchableTitle: { $fulltext: "你好 世界 hello" },
    });
  });

  it("preserves configured operator transforms alongside default full-text tokenization", () => {
    const fields = new Map<string, ConnectionFieldOptions<Book>>([
      [
        "title",
        { field: "title", type: "string", fulltext: "searchableTitle" },
      ],
    ]);
    const { filterQuerySchema } = createFilter(
      "BookOperatorTransforms",
      fields,
      {
        maxDepth: 5,
        maxConditions: 20,
        maxOrBranches: 5,
        maxArrayLength: 100,
        operatorTransforms: {
          $eq: (value) => (typeof value === "string" ? value.trim() : value),
        },
      },
    );
    expect(
      filterQuerySchema.parse({
        title: { $eq: "  Exact Title!  ", $fulltext: "你好世界 HELLO!" },
      }),
    ).toEqual({
      title: { $eq: "Exact Title!" },
      searchableTitle: { $fulltext: "你好 世界 hello" },
    });
  });

  it("allows explicitly configured full-text transforms to override the default", () => {
    const fields = new Map<string, ConnectionFieldOptions<Book>>([
      [
        "title",
        { field: "title", type: "string", fulltext: "searchableTitle" },
      ],
    ]);
    const { filterQuerySchema } = createFilter("BookCustomFullText", fields, {
      maxDepth: 5,
      maxConditions: 20,
      maxOrBranches: 5,
      maxArrayLength: 100,
      operatorTransforms: { $fulltext: (value) => value.trim() },
    });
    expect(
      filterQuerySchema.parse({ title: { $fulltext: "  Custom TERMS!  " } }),
    ).toEqual({
      searchableTitle: { $fulltext: "Custom TERMS!" },
    });
  });

  it("leaves query fragments produced by replacement callbacks unchanged", () => {
    const fields = new Map<string, ConnectionFieldOptions<Book>>([
      [
        "title",
        {
          field: "title",
          type: "string",
          replacement: () => ({
            searchableTitle: { $fulltext: "KEEP Original!" },
          }),
        },
      ],
    ]);
    const { filterQuerySchema } = createFilter("BookCallbackFragment", fields);
    expect(filterQuerySchema.parse({ title: "input" })).toEqual({
      searchableTitle: { $fulltext: "KEEP Original!" },
    });
  });

  it("transforms $between filters through the filter query schema", () => {
    const fieldOptionsMap = new Map<string, ConnectionFieldOptions<Book>>([
      ["rating", { field: "rating", type: "number" }],
    ]);

    const { filterQuerySchema } = createFilter("BookBetween", fieldOptionsMap);

    expect(filterQuerySchema.parse({ rating: { $between: [3, 5] } })).toEqual({
      rating: { $gte: 3, $lte: 5 },
    });
  });

  it("parses scalar values from GraphQL literals", () => {
    const fieldOptionsMap = new Map<string, ConnectionFieldOptions<Book>>([
      ["title", { field: "title", type: "string" }],
      ["rating", { field: "rating", type: "number" }],
      ["published", { field: "published", type: "boolean" }],
    ]);

    const { Filter } = createFilter("BookLiteral", fieldOptionsMap);

    expect(
      Filter.coerceInputLiteral?.({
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
                  name: { kind: Kind.NAME, value: "$in" },
                  value: {
                    kind: Kind.LIST,
                    values: [
                      { kind: Kind.STRING, value: "A" },
                      { kind: Kind.ENUM, value: "B" },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: Kind.OBJECT_FIELD,
            name: { kind: Kind.NAME, value: "rating" },
            value: {
              kind: Kind.OBJECT,
              fields: [
                {
                  kind: Kind.OBJECT_FIELD,
                  name: { kind: Kind.NAME, value: "$gte" },
                  value: { kind: Kind.FLOAT, value: "4.5" },
                },
                {
                  kind: Kind.OBJECT_FIELD,
                  name: { kind: Kind.NAME, value: "$lte" },
                  value: { kind: Kind.INT, value: "5" },
                },
              ],
            },
          },
          {
            kind: Kind.OBJECT_FIELD,
            name: { kind: Kind.NAME, value: "published" },
            value: {
              kind: Kind.OBJECT,
              fields: [
                {
                  kind: Kind.OBJECT_FIELD,
                  name: { kind: Kind.NAME, value: "$eq" },
                  value: { kind: Kind.BOOLEAN, value: true },
                },
              ],
            },
          },
        ],
      }),
    ).toEqual({
      title: { $in: ["A", "B"] },
      rating: { $gte: 4.5, $lte: 5 },
      published: { $eq: true },
    });
  });

  it("coerces variables nested inside a filter literal before validating the filter", async () => {
    const { Filter } = createFilter<Book>(
      "Book",
      new Map([["title", { field: "title", type: "string" }]]),
    );
    const schema = new GraphQLSchema({
      query: new GraphQLObjectType({
        name: "Query",
        fields: {
          book: {
            type: GraphQLString,
            args: { filter: { type: Filter } },
            resolve: (_, { filter }) => JSON.stringify(filter),
          },
        },
      }),
    });
    const source =
      'query($title: String = "Default") { book(filter: {title: $title}) }';
    for (const title of [undefined, "Provided"]) {
      expect(
        await graphql({ schema, source, variableValues: { title } }),
      ).toEqual({
        data: { book: JSON.stringify({ title: title ?? "Default" }) },
      });
    }
  });

  it("reports invalid filter values", () => {
    const fieldOptionsMap = new Map<string, ConnectionFieldOptions<Book>>([
      ["title", { field: "title", type: "string" }],
    ]);

    const { Filter } = createFilter("BookInvalid", fieldOptionsMap);

    expect(() => Filter.coerceInputValue(["book"])).toThrow();
    expect(() => Filter.coerceInputValue(JSON.stringify("book"))).toThrow();
    expect(() => Filter.coerceInputValue("{")).toThrow(
      "Filter must be a valid JSON string",
    );
    expect(
      Filter.coerceInputLiteral?.({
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
                  value: { kind: Kind.NULL },
                },
              ],
            },
          },
        ],
      }),
    ).toEqual({
      title: { $eq: null },
    });
    expect(Filter.coerceOutputValue({ title: { $eq: "GraphQL" } })).toEqual({
      title: { $eq: "GraphQL" },
    });
  });
});
