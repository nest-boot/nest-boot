import { EntityMetadata, ReferenceKind, t } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";
import * as fc from "fast-check";

import { createAuthPrimaryKeyHook } from "./create-auth-primary-key-hook.util.js";

class Account extends BaseEntity {}

it("rejects invalid Auth key strategies and non-string IDs", () => {
  expect(() =>
    createAuthPrimaryKeyHook([Account], {
      type: "text" as never,
      generate: () => "1",
    }),
  ).toThrow(/uuid or bigint/);
  expect(() =>
    createAuthPrimaryKeyHook([Account], {
      type: "uuid",
      generate: 42 as never,
    }),
  ).toThrow(TypeError);
  const meta = new EntityMetadata({ class: Account });
  createAuthPrimaryKeyHook([Account], {
    type: "bigint",
    generate: () => 1n as never,
  })(meta);
  expect(() =>
    meta.properties.id.onCreate?.(new Account(), {} as never),
  ).toThrow(/string/);
});

it("binds the strategy to its own class regardless of registration order", async () => {
  class Other extends BaseEntity {}
  const sample = fc.oneof(
    fc.record({ type: fc.constant("uuid" as const), id: fc.uuid() }),
    fc.record({
      type: fc.constant("bigint" as const),
      id: fc.bigInt(-(2n ** 63n), 2n ** 63n - 1n).map(String),
    }),
  );
  await fc.assert(
    fc.property(sample, fc.boolean(), ({ type, id }, reverse) => {
      const configure = createAuthPrimaryKeyHook([Account], {
        type,
        generate: () => id,
      });
      const meta = new EntityMetadata({ class: Account });
      const other = new EntityMetadata({ class: Other });
      for (const target of reverse ? [other, meta] : [meta, other]) {
        configure(target);
      }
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
      expect(key.onCreate?.(new Account(), {} as never)).toBe(id);
    }),
  );
});
