import { BaseEntity } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import { ConnectionBuilder } from "./connection.builder.js";

class SpecIssueEntity extends BaseEntity {
  number!: number;

  title!: string;

  searchableTitle!: string;

  startedAt!: Date | null;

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
          type: "date",
          filterable: true,
          sortable: true,
        })
        .addField({
          field: "author_name",
          replacement: "author.name",
          type: "string",
          sortable: true,
          filterable: true,
        })
        .addField({
          field: "custom_search",
          type: "string",
          replacement: ({ operator, value }) => ({
            title: { [operator]: value },
          }),
        }),
    ).toEqualTypeOf<ConnectionBuilder<SpecIssueEntity>>();

    // @ts-expect-error camelCase entity property names must not be exposed directly
    builder.addField({ field: "startedAt", type: "date", filterable: true });

    builder.addField({
      // @ts-expect-error camelCase alias names are rejected even with replacement
      field: "startedAt",
      replacement: "startedAt",
      type: "date",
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
      type: "date",
    });

    builder.addField({
      // @ts-expect-error trailing underscores are rejected
      field: "started_at_",
      replacement: "startedAt",
      type: "date",
    });

    builder.addField({
      // @ts-expect-error consecutive underscores are rejected
      field: "started__at",
      replacement: "startedAt",
      type: "date",
    });

    // @ts-expect-error snake_case aliases that do not exist on the entity require replacement
    builder.addField({ field: "started_at", type: "date", filterable: true });

    builder.addField({
      field: "number",
      // @ts-expect-error invalid replacement paths are rejected even when field exists on entity
      replacement: "nonExistent",
      type: "number",
    });

    const callback = {
      field: "label",
      type: "string",
      replacement: () => ({ title: "book" }),
    } as const;
    builder.addField({ ...callback, sortable: false });
    // @ts-expect-error filter callbacks do not identify sortable entity paths
    builder.addField({ ...callback, sortable: true });

    const indexedBuilder = new ConnectionBuilder(SpecIndexedEntity);
    expectTypeOf(
      indexedBuilder
        .addField({ field: "id", type: "string", sortable: true })
        .addField({ field: "title", type: "string", filterable: true }),
    ).toEqualTypeOf<ConnectionBuilder<SpecIndexedEntity>>();

    // @ts-expect-error camelCase fields remain rejected on entities with string index signatures
    indexedBuilder.addField({ field: "startedAt", type: "date" });
  });
});
