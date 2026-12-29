import type { RawQueryFragment } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import { ConnectionBuilder } from "./connection.builder.js";
import { OrderDirection } from "./enums/index.js";
import type {
  BulkArgsInterface,
  ConnectionReplacementArgs,
  OrderFieldKey,
} from "./interfaces/index.js";

class SpecIssueEntity extends BaseEntity {
  number!: number;

  title!: string;

  searchableTitle!: string;

  startedAt!: Date | null;

  due!: string;

  labels!: string[];

  author!: {
    name: string;
  };
}

class SpecIndexedEntity extends BaseEntity {
  [key: string]: unknown;

  title!: string;

  startedAt!: Date | null;
}

describe("ConnectionBuilder field name type contracts", () => {
  it("allows arrays only on non-temporal fields", () => {
    const builder = new ConnectionBuilder(SpecIssueEntity);
    builder.addField({ field: "labels", type: "string", array: true });
    // @ts-expect-error Calendar dates must be scalar.
    builder.addField({ field: "due", type: "date", array: true });
    builder.addField({
      field: "started_at",
      type: "datetime",
      replacement: "startedAt",
      // @ts-expect-error Timestamp aliases must be scalar.
      array: true,
    });
  });

  it("accepts lowercase snake_case fields and rejects non-snake_case or unmapped fields", () => {
    const builder = new ConnectionBuilder(SpecIssueEntity);

    expectTypeOf(
      builder
        .addField({
          field: "number",
          type: "number",
          filterable: true,
          sortable: true,
        })
        .addField({
          field: "title",
          type: "string",
          fulltext: "searchableTitle",
          prefix: true,
          filterable: true,
        })
        .addField({
          field: "started_at",
          replacement: "startedAt",
          type: "datetime",
          filterable: true,
          sortable: true,
        })
        .addField({
          field: "author_name",
          replacement: "author.name",
          type: "string",
          filterable: true,
        })
        .addField({
          field: "custom_search",
          type: "string",
          replacement: ({ operator, value }) => ({
            title: { [operator]: value },
          }),
        })
        .build().OrderField,
    ).toEqualTypeOf<{ ID: "id"; NUMBER: "number"; STARTED_AT: "startedAt" }>();

    builder.addField({
      // @ts-expect-error camelCase entity property names must not be exposed directly
      field: "startedAt",
      type: "datetime",
      filterable: true,
    });

    builder.addField({
      // @ts-expect-error camelCase alias names are rejected even with replacement
      field: "startedAt",
      replacement: "startedAt",
      type: "datetime",
    });

    builder.addField({
      // @ts-expect-error dot-separated paths are rejected as public field names
      field: "author.name",
      replacement: "author.name",
      type: "string",
    });

    builder.addField({
      // @ts-expect-error leading underscores are rejected
      field: "_started_at",
      replacement: "startedAt",
      type: "datetime",
    });

    builder.addField({
      // @ts-expect-error trailing underscores are rejected
      field: "started_at_",
      replacement: "startedAt",
      type: "datetime",
    });

    builder.addField({
      // @ts-expect-error consecutive underscores are rejected
      field: "started__at",
      replacement: "startedAt",
      type: "datetime",
    });

    // @ts-expect-error snake_case aliases that do not exist on the entity require replacement
    builder.addField({
      field: "started_at",
      type: "datetime",
      filterable: true,
    });

    builder.addField({
      field: "number",
      // @ts-expect-error invalid replacement paths are rejected even when field exists on entity
      replacement: "nonExistent",
      type: "number",
    });

    // @ts-expect-error Relations cannot provide a scalar cursor.
    builder.addField({ field: "author", type: "string", sortable: true });
    // @ts-expect-error Arrays cannot provide a scalar cursor.
    builder.addField({ field: "labels", type: "string", sortable: true });
    const nested = {
      field: "author_name",
      replacement: "author.name",
      type: "string",
    } as const;
    // @ts-expect-error Related fields are filter-only.
    builder.addField({ ...nested, sortable: true });
    // @ts-expect-error A scalar public alias does not turn a relation into a sortable field.
    builder.addField({ ...nested, field: "title", sortable: true });
    const { Connection } = builder.build();
    void Connection.find({
      first: 1,
      // @ts-expect-error Direct service calls cannot order by a path either.
      orderBy: { field: "author.name", direction: OrderDirection.ASC },
    });

    const callback = {
      field: "label",
      type: "string",
      replacement: () => ({ title: "book" }),
    } as const;
    builder.addField({ ...callback, sortable: false });
    // @ts-expect-error Replacement callbacks must return an object predicate.
    builder.addField({ ...callback, replacement: () => "id" });
    // @ts-expect-error filter callbacks do not identify sortable entity paths
    builder.addField({ ...callback, sortable: true });

    const indexedBuilder = new ConnectionBuilder(SpecIndexedEntity);
    expectTypeOf(
      indexedBuilder
        .addField({ field: "id", type: "string", sortable: true })
        .addField({ field: "title", type: "string", filterable: true })
        .build().OrderField,
    ).toEqualTypeOf<{ ID: "id" }>();

    // @ts-expect-error camelCase fields remain rejected on entities with string index signatures
    indexedBuilder.addField({ field: "startedAt", type: "datetime" });
  });
});

it("infers public order keys and their scalar targets from the chain", () => {
  const definition = new ConnectionBuilder(SpecIssueEntity)
    .addField({ field: "number", type: "number", sortable: true })
    .addField({ field: "title", type: "string", filterable: true })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      type: "datetime",
      sortable: true,
    })
    .addField({
      field: "last_activity",
      replacement: "startedAt",
      type: "datetime",
      sortable: true,
    })
    .build();

  interface Expected {
    ID: "id";
    NUMBER: "number";
    CREATED_AT: "createdAt";
    LAST_ACTIVITY: "startedAt";
  }
  expectTypeOf<OrderFieldKey<typeof definition>>().toEqualTypeOf<
    keyof Expected
  >();
  expectTypeOf(definition.OrderField).toEqualTypeOf<Expected>();
  expectTypeOf(definition.SpecIssueEntityOrderField).toEqualTypeOf<Expected>();
  const bulk = new definition.BulkArgs();
  expectTypeOf(bulk).toEqualTypeOf<BulkArgsInterface<SpecIssueEntity>>();
  bulk.filter = { id: { $in: ["a", "b"] } };
  bulk.query = "title:book";
  // @ts-expect-error Bulk selection spans matching pages.
  bulk.first = 10;
  // @ts-expect-error Sorting cannot change the target set.
  bulk.orderBy = { field: "startedAt", direction: OrderDirection.ASC };
  const direction = OrderDirection.ASC;
  const args = new definition.ConnectionArgs();
  args.orderBy = { field: "startedAt", direction };
  void definition.Connection.find(args);
  const lazy = { field: "searchableTitle", direction } as const;
  // @ts-expect-error Unregistered scalars may be lazy.
  void definition.Connection.find({ first: 1, orderBy: lazy });
  // @ts-expect-error Filter-only columns are not public sort keys.
  args.orderBy = { field: "title", direction };
  const hidden = new ConnectionBuilder(SpecIssueEntity)
    .addField({ field: "id", type: "string", sortable: false })
    .addField({ field: "title", type: "string", sortable: true })
    .build();
  expectTypeOf(hidden.OrderField).toEqualTypeOf<{ TITLE: "title" }>();

  const overridden = new ConnectionBuilder(SpecIssueEntity)
    .addField({ field: "title", type: "string", sortable: true })
    .addField({ field: "title", type: "string", filterable: true })
    .addField({ field: "id", type: "string", sortable: false })
    .addField({ field: "id", type: "string" })
    .build();
  expectTypeOf(overridden.OrderField).toEqualTypeOf<{ ID: "id" }>();
});

it("checks sortable column types, including aliases, nullable values and calendar dates", () => {
  class Issue extends SpecIssueEntity {
    visible!: boolean | null;
    dueDate!: string | null;
  }
  const builder = new ConnectionBuilder(Issue);
  builder.addField({ field: "visible", type: "boolean", sortable: true });
  builder.addField({
    field: "due_date",
    replacement: "dueDate",
    type: "date",
    sortable: true,
  });
  const timestamp = {
    field: "started",
    replacement: "startedAt",
    type: "date",
    sortable: true,
  } as const;
  // @ts-expect-error Calendar dates require string properties.
  builder.addField(timestamp);
  // @ts-expect-error Numbers produce numeric cursors.
  builder.addField({ field: "number", type: "string", sortable: true });
  builder.addField({
    field: "rank",
    replacement: "number",
    type: "boolean",
    // @ts-expect-error An alias uses the type of its target.
    sortable: true,
  });
  builder.addField({
    field: "started",
    replacement: "startedAt",
    type: "number",
    // @ts-expect-error A date property requires date cursors.
    sortable: true,
  });
  // @ts-expect-error Nullable booleans still require boolean cursors.
  builder.addField({ field: "visible", type: "number", sortable: true });
  // @ts-expect-error Timestamps require Date properties.
  builder.addField({ field: "title", type: "datetime", sortable: true });
});

it("infers filter aliases with computed replacement paths", () => {
  const property = "created" as "created" | "updated";
  new ConnectionBuilder(SpecIssueEntity).addField({
    field: "timestamp",
    replacement: `${property}At`,
    type: "datetime",
    filterable: true,
  });
});

it("infers SQL operands only for temporal callbacks", () => {
  new ConnectionBuilder(SpecIssueEntity)
    .addField({
      field: "date_window",
      type: "datetime",
      replacement: ({ operator, value }) => {
        expectTypeOf(value).not.toBeAny();
        expectTypeOf(value).toEqualTypeOf<
          ConnectionReplacementArgs<"datetime", false>["value"]
        >();
        if (operator === "$in" || operator === "$nin") {
          expectTypeOf(value).toEqualTypeOf<
            (string | Date | RawQueryFragment | null)[]
          >();
        }
        return { startedAt: { [operator]: value } };
      },
    })
    .addField({
      field: "text",
      type: "string",
      replacement: ({ operator, value }) => {
        if (Array.isArray(value)) {
          value.map((item) => {
            // @ts-expect-error Membership lists can include null.
            return item.trim();
          });
        }
        return { title: { [operator]: value } };
      },
    })
    .addField({
      field: "tags",
      type: "string",
      array: true,
      replacement: ({ operator, value }) => {
        if (operator === "$in" || operator === "$nin") {
          expectTypeOf(value).toEqualTypeOf<(string | null)[]>();
        } else if (operator === "$contains" || operator === "$overlap") {
          expectTypeOf(value).toEqualTypeOf<string[]>();
        }
        return { title: { [operator]: value } };
      },
    });
});
