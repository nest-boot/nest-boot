import {
  EntityMetadata,
  type EntityProperty,
  ReferenceKind,
} from "@mikro-orm/core";
import * as fc from "fast-check";

import { sharedColumnOwners } from "./shared-column-owners.util.js";

/**
 * @param fieldNames - Physical columns of a test property.
 * @param options - Extra metadata for the mapping.
 * @returns A property with the fields used during schema generation.
 */
function property(fieldNames: string[], options: Partial<EntityProperty> = {}) {
  return { fieldNames, ...options } as EntityProperty;
}

const tenant = property(["org_id"]);
const department = property(["department_id"]);
const composite = property(["org_id", "department_id"], {
  kind: ReferenceKind.MANY_TO_ONE,
  hidden: true,
  mapToPk: true,
});

/**
 * @param props - Mapped properties.
 * @param relations - Relations included in both metadata lists.
 * @returns The single-column definitions for the test table.
 */
function owners(props: EntityProperty[], relations: EntityProperty[]) {
  return sharedColumnOwners(
    new EntityMetadata({
      props: [...props, ...relations],
      relations,
    }),
  );
}

it("uses physical column names independently of property names and order", async () => {
  await fc.assert(
    fc.property(
      fc.string(),
      fc.boolean(),
      fc.boolean(),
      (name, reverseProps, reverseColumns) => {
        const fields = [...composite.fieldNames];
        const props = [
          { kind: ReferenceKind.ONE_TO_MANY } as EntityProperty,
          department,
          tenant,
          property(["org_id"], { persist: false }),
        ];
        const relation = {
          ...composite,
          name,
          fieldNames: reverseColumns ? fields.reverse() : fields,
        };
        expect(
          owners(reverseProps ? props.reverse() : props, [relation]),
        ).toEqual(new Set([tenant, department]));
      },
    ),
  );
});

it.each([
  { kind: ReferenceKind.ONE_TO_ONE },
  { hidden: false },
  { mapToPk: false },
  { persist: false },
  { fieldNames: ["org_id"] },
  { fieldNames: ["org_id", "missing"] },
])("leaves other mappings unchanged for %o", (options) => {
  expect(
    owners([tenant, department], [{ ...composite, ...options }]).size,
  ).toBe(0);
});

it("skips an ambiguous mapping without affecting other constraints", () => {
  const backup = property(["backup_id"]);
  const other = { ...composite, fieldNames: ["org_id", "backup_id"] };
  expect(
    owners(
      [tenant, department, property(["department_id"]), backup],
      [composite, other],
    ),
  ).toEqual(new Set([tenant, backup]));
});

it("skips a constraint when a shared column only has a virtual mapping", () => {
  expect(
    owners(
      [tenant, property(["department_id"], { persist: false })],
      [composite],
    ).size,
  ).toBe(0);
});

it("does not scan property metadata for tables without composite mappings", () => {
  const readProperties = vi.fn(() => []);
  const meta = Object.defineProperty(
    new EntityMetadata({ relations: [] }),
    "props",
    {
      get: readProperties,
    },
  );
  expect(sharedColumnOwners(meta).size).toBe(0);
  expect(readProperties).not.toHaveBeenCalled();
});

it("does not treat a hidden single-column relation as a constraint on itself", () => {
  expect(owners([], [{ ...composite, fieldNames: ["org_id"] }]).size).toBe(0);
});
