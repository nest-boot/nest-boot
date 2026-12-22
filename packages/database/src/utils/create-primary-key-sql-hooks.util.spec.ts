import {
  Configuration,
  EntityMetadata,
  MetadataStorage,
  ReferenceKind,
} from "@mikro-orm/core";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import * as fc from "fast-check";

import { BaseEntity } from "../entities/base.entity.js";
import { createPrimaryKeySqlHooks } from "./create-primary-key-sql-hooks.util.js";
import { mixinTenant } from "./mixin-tenant.util.js";
import { withPrimaryKeyType } from "./with-primary-key-type.util.js";

const platform = new Configuration({
  driver: PostgreSqlDriver,
  dbName: "test",
  discovery: { warnWhenNoEntities: false },
}).getPlatform();

class Tenant extends BaseEntity {}
class Document extends mixinTenant(BaseEntity, {
  property: { entity: () => Tenant },
}) {}

const render = withPrimaryKeyType(
  () => Tenant,
  (columns, type) => `${columns.tenant}::${type}`,
);

/**
 * @param column - SQL column type discovered after policy registration.
 * @returns The dependent metadata for one connection.
 */
function discover(column?: string) {
  const hooks = createPrimaryKeySqlHooks();
  const metadata = new MetadataStorage();
  const doc = new EntityMetadata({
    class: Document,
    policies: [{ using: render, check: render }],
    triggers: [{ timing: "before", events: ["insert"], body: render }],
  });
  doc.addProperty({ name: "tenant", kind: ReferenceKind.MANY_TO_ONE });
  metadata.set(Document, doc);
  hooks.onMetadata(doc, platform);
  if (column) {
    const tenant = new EntityMetadata({ class: Tenant });
    hooks.onMetadata(tenant, platform);
    tenant.addProperty({ name: "id", primary: true, columnTypes: [column] });
  }
  hooks.afterDiscovered(metadata);
  return doc;
}

it("keeps tenant defaults, policy predicates and triggers local to each connection", async () => {
  const uuid = { column: "uuid", type: "uuid" };
  const bigint = fc
    .constantFrom("bigint", "int8", "bigserial")
    .map((column) => ({ column, type: "bigint" }));
  await fc.assert(
    fc.property(
      bigint,
      fc.boolean(),
      fc.stringMatching(/^[a-z_]{1,24}$/),
      (integer, reverse, name) => {
        const cases = reverse ? [integer, uuid] : [uuid, integer];
        const docs = cases.map(({ column }) => discover(column));
        for (const [index, doc] of docs.entries()) {
          const { type } = cases[index];
          expect(doc.properties.tenant.defaultRaw).toBe(
            `(NULLIF(current_setting('app.tenant.id'::text, true), ''::text))::${type}`,
          );
          const [policy] = doc.policies;
          for (const callback of [
            policy.using,
            policy.check,
            doc.triggers[0].body,
          ]) {
            expect((callback as typeof render)({ tenant: name })).toBe(
              `${name}::${type}`,
            );
          }
        }
        expect(render({ tenant: name })).toBe(`${name}::uuid`);
      },
    ),
  );
});

it.each(["text", "varchar(64)", "integer", undefined])(
  "rejects unsupported or missing tenant ID mappings (%s)",
  (column) => {
    expect(() => discover(column)).toThrow(
      `Unsupported primary key type for Tenant.id: ${column ?? "unknown"}`,
    );
  },
);

it("reports the target when discovery has not resolved its ID column", () => {
  const hooks = createPrimaryKeySqlHooks();
  const tenant = new EntityMetadata({ class: Tenant });
  const doc = new EntityMetadata({
    class: Document,
    policies: [{ using: render }],
  });
  hooks.onMetadata(tenant, platform);
  hooks.onMetadata(doc, platform);
  const using = doc.policies[0].using as typeof render;
  const error = "Unsupported primary key type for Tenant.id: unknown";
  expect(() => using({ tenant: "tenant_id" })).toThrow(error);
  tenant.addProperty({ name: "id", primary: true });
  expect(() => using({ tenant: "tenant_id" })).toThrow(error);
});

it("leaves explicit policy SQL and relations without a session default alone", () => {
  class Manual extends mixinTenant(BaseEntity, {
    property: { entity: () => Tenant },
    policy: false,
  }) {}
  const hooks = createPrimaryKeySqlHooks();
  const metadata = new MetadataStorage();
  const using = () => "current_user = owner";
  const expression =
    "create trigger audit after insert on manual execute function log_insert()";
  const meta = new EntityMetadata({
    class: Manual,
    triggers: [{ timing: "after", events: ["insert"], expression }],
    policies: [{ using }, { check: "true" }],
  });
  meta.addProperty({ name: "tenant", kind: ReferenceKind.MANY_TO_ONE });
  metadata.set(Manual, meta);
  hooks.onMetadata(meta, platform);
  hooks.afterDiscovered(metadata);
  expect(meta.policies).toStrictEqual([{ using }, { check: "true" }]);
  expect(meta.triggers[0]).not.toHaveProperty("body");
  expect(meta.properties.tenant.defaultRaw).toBeUndefined();
});
