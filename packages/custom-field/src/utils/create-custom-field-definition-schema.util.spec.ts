import * as fc from "fast-check";

import { createCustomFieldDefinitionSchema } from "./create-custom-field-definition-schema.util.js";

it("validates role restrictions against each application's catalog on create and update", async () => {
  const catalog = fc.subarray(["owner", "admin", "finance", "support"]);
  const roles = fc.option(catalog);
  await fc.assert(
    fc.property(
      catalog,
      catalog,
      roles,
      roles,
      (first, second, readRoles, writeRoles) => {
        const schemas = [first, second].map((active) =>
          createCustomFieldDefinitionSchema((role) => active.includes(role)),
        );
        const restrictions = { readRoles, writeRoles };
        for (const [index, active] of [first, second].entries()) {
          const expected = [...(readRoles ?? []), ...(writeRoles ?? [])].every(
            (role) => active.includes(role),
          );
          const create = schemas[index].safeParse({
            key: "size",
            name: "Size",
            ...restrictions,
          });
          const update = schemas[index].partial().safeParse(restrictions);
          for (const result of [create, update]) {
            expect(result.success).toBe(expected);
            if (result.success) {
              expect(result.data).toMatchObject(restrictions);
            }
          }
        }
      },
    ),
  );
});
