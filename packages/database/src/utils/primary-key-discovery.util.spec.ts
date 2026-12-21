import {
  EntityMetadata,
  EntitySchema,
  ReferenceKind,
  t,
} from "@mikro-orm/core";
import * as fc from "fast-check";

import { BaseEntity } from "../entities/base.entity.js";
import { entityPrimaryKey } from "./entity-primary-key.util.js";
import { primaryKeyDiscovery } from "./primary-key-discovery.util.js";
import { primaryKeySql } from "./primary-key-sql.util.js";

class Order extends BaseEntity {}

it("rejects conflicting strategies before discovery and accepts identical ones", () => {
  const feature = {
    entities: [Order],
    primaryKey: { type: "text" as const, generate: () => "abc" },
  };
  expect(primaryKeyDiscovery([feature, feature])).toBeTypeOf("function");
  expect(() =>
    primaryKeyDiscovery([
      feature,
      {
        entities: [Order],
        primaryKey: { type: "bigint", generate: () => "1" },
      },
    ]),
  ).toThrow(/Conflicting primaryKey.*Order/);
  expect(() =>
    primaryKeyDiscovery([{ ...feature, entities: ["*.ts"] }]),
  ).toThrow(/BaseEntity/);
});

it("rejects invalid primary key options and non-string generators", () => {
  expect(() =>
    entityPrimaryKey({ type: "integer" as never, generate: () => "1" }),
  ).toThrow(TypeError);
  const key = entityPrimaryKey({ type: "bigint", generate: () => 1n as never });
  expect(() => key.onCreate()).toThrow(/string/);
});

it("binds the strategy to its own class regardless of registration order", async () => {
  class Other extends BaseEntity {}
  const sample = fc.oneof(
    fc.record({ type: fc.constant("uuid" as const), id: fc.uuid() }),
    fc.record({
      type: fc.constant("bigint" as const),
      id: fc.bigInt(-(2n ** 63n), 2n ** 63n - 1n).map(String),
    }),
    fc.record({
      type: fc.constant("text" as const),
      id: fc.string({ unit: "binary", maxLength: 64 }),
    }),
  );
  await fc.assert(
    fc.property(sample, fc.boolean(), ({ type, id }, reverse) => {
      const features = [
        { entities: [Order], primaryKey: { type, generate: () => id } },
        { entities: [Other] },
      ];
      const configure = primaryKeyDiscovery(
        reverse ? features.reverse() : features,
      );
      const meta = new EntityMetadata({ class: Order });
      const other = new EntityMetadata({ class: Other });
      other.policies.push(
        {
          name: "owner_key",
          using: primaryKeySql(
            () => Order,
            (_, type) => type,
          ),
        },
        {
          name: "local_key",
          using: primaryKeySql(
            () => Other,
            (_, type) => type,
          ),
        },
      );
      configure?.(other);
      configure?.(meta);
      expect(
        other.policies.map(({ using }) =>
          typeof using === "function" ? using({} as never, {} as never) : using,
        ),
      ).toEqual([type, "uuid"]);
      expect(other.properties.id).toBeUndefined();
      const key = meta.properties.id;
      expect(key).toMatchObject({
        name: "id",
        primary: true,
        kind: ReferenceKind.SCALAR,
        runtimeType: "string",
        autoincrement: false,
        type,
      });
      expect(key.customType instanceof t.bigint).toBe(type === "bigint");
      if (key.customType instanceof t.bigint) {
        expect(key.customType.convertToJSValue(id)).toBe(id);
      }
      expect(key.onCreate?.(new Order(), {} as never)).toBe(id);
    }),
  );
});

it("preserves key mapping and serialization without leaking old storage options", () => {
  const meta = new EntityMetadata({ class: Order });
  const storage = {
    columnTypes: ["bigint"],
    customType: new t.bigint("string"),
    customTypes: [new t.bigint("string")],
    length: 8,
    precision: 10,
    scale: 2,
    unsigned: true,
    generated: "always as identity",
    default: 10,
    defaultRaw: "nextval('order_seq')",
  };
  const mapping = {
    fieldNames: ["external_id"],
    hidden: true,
    comment: "External ID",
    serializedName: "externalId",
  };
  meta.addProperty({ name: "id", primary: true, ...mapping, ...storage });
  const original = meta.properties.id;
  const configure = primaryKeyDiscovery([
    { entities: [Order], primaryKey: { type: "text", generate: () => "A" } },
  ]);
  configure?.(meta);
  expect(meta.properties.id).toMatchObject({ ...mapping, type: "text" });
  for (const option of Object.keys(storage)) {
    expect(meta.properties.id).not.toHaveProperty(option);
  }
  expect(original).toMatchObject(storage);
});

it("skips unconfigured features and rejects incompatible registrations", () => {
  expect(primaryKeyDiscovery([{ entities: [Order] }])).toBeUndefined();
  const primaryKey = { type: "text" as const, generate: () => "id" };
  expect(primaryKeyDiscovery([{ primaryKey }])).toBeUndefined();
  expect(() =>
    primaryKeyDiscovery([{ entities: [undefined as never], primaryKey }]),
  ).toThrow(/BaseEntity/);
  const schema = new EntitySchema({
    name: "Legacy",
    properties: { id: { type: "string", primary: true } },
  });
  expect(() =>
    primaryKeyDiscovery([{ entities: [schema], primaryKey }]),
  ).toThrow(/BaseEntity/);
  expect(() =>
    primaryKeyDiscovery([{ entities: [class Plain {}], primaryKey }]),
  ).toThrow(/BaseEntity/);
  for (const key of [
    { ...primaryKey, type: "bigint" as const },
    { ...primaryKey, generate: () => "ID" },
  ]) {
    expect(() =>
      primaryKeyDiscovery([
        { entities: [Order], primaryKey },
        { entities: [Order], primaryKey: key },
      ]),
    ).toThrow(/Conflicting primaryKey.*Order/);
  }
  expect(() =>
    entityPrimaryKey({ type: "text", generate: 42 as never }),
  ).toThrow(/generate function/);
});
