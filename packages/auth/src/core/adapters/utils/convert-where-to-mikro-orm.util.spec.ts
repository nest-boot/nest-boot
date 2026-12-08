import { Raw } from "@mikro-orm/core";

import { convertWhereToMikroOrm } from "./convert-where-to-mikro-orm.util.js";

/**
 * Unit tests for convertWhereToMikroOrm
 *
 * Locks down AND/OR connector semantics to prevent returning raw arrays
 * that MikroORM interprets as OR (which caused an OIDC login identity
 * collision bug in production).
 */

/**
 * Helper to construct a Where condition.
 * @param field - Field name to inspect.
 * @param operator - Comparison operator to apply.
 * @param value - Value to inspect or transform.
 * @param connector - Logical connector between conditions.
 * @param mode - Case-sensitivity mode for string comparisons.
 * @returns A Better Auth condition with the supplied comparison settings.
 */
function makeWhere(
  field: string,
  operator: string,
  value: unknown,
  connector: "AND" | "OR" = "AND",
  mode: "insensitive" | "sensitive" = "sensitive",
) {
  return { connector, field, mode, operator, value } as Parameters<
    typeof convertWhereToMikroOrm
  >[0][number];
}

describe("convertWhereToMikroOrm", () => {
  describe("AND connector", () => {
    it("should merge multiple AND conditions into a $and object (OIDC login reproduction)", () => {
      const where = [
        makeWhere("accountId", "eq", "w9mj34kow1sc", "AND"),
        makeWhere("providerId", "eq", "oidc", "AND"),
      ];
      const result = convertWhereToMikroOrm(where);
      // Must be a $and object, not an array (arrays are interpreted as $or by MikroORM)
      expect(result).toEqual({
        $and: [
          { accountId: { $eq: "w9mj34kow1sc" } },
          { providerId: { $eq: "oidc" } },
        ],
      });
      expect(Array.isArray(result)).toBe(false);
    });
    it("should default to AND when connector is omitted", () => {
      const where = [
        { field: "name", operator: "eq", value: "test" },
        { field: "age", operator: "gt", value: 18 },
      ] as Parameters<typeof convertWhereToMikroOrm>[0];
      const result = convertWhereToMikroOrm(where);
      expect(result).toEqual({
        $and: [{ name: { $eq: "test" } }, { age: { $gt: 18 } }],
      });
    });
    it("should handle duplicate fields correctly (range query, no key override)", () => {
      const where = [
        makeWhere("createdAt", "gte", "2024-01-01"),
        makeWhere("createdAt", "lt", "2025-01-01"),
      ];
      const result = convertWhereToMikroOrm(where);
      expect(result).toEqual({
        $and: [
          { createdAt: { $gte: "2024-01-01" } },
          { createdAt: { $lt: "2025-01-01" } },
        ],
      });
    });
  });
  describe("OR connector", () => {
    it("should wrap all OR conditions in a $or object", () => {
      const where = [
        makeWhere("email", "eq", "a@test.com", "OR"),
        makeWhere("email", "eq", "b@test.com", "OR"),
      ];
      const result = convertWhereToMikroOrm(where);
      expect(result).toEqual({
        $or: [
          { email: { $eq: "a@test.com" } },
          { email: { $eq: "b@test.com" } },
        ],
      });
    });
  });
  describe("mixed AND/OR", () => {
    it("combines AND conditions with the OR group", () => {
      const where = [
        makeWhere("accountId", "eq", "xxx", "AND"),
        makeWhere("providerId", "eq", "oidc", "AND"),
        makeWhere("status", "eq", "active", "OR"),
      ];
      const result = convertWhereToMikroOrm(where);
      expect(result).toEqual({
        $and: [
          { accountId: { $eq: "xxx" } },
          { providerId: { $eq: "oidc" } },
          { $or: [{ status: { $eq: "active" } }] },
        ],
      });
    });
    it("keeps every OR condition in one group", () => {
      const where = [
        makeWhere("a", "eq", "1", "AND"),
        makeWhere("b", "eq", "2", "AND"),
        makeWhere("c", "eq", "3", "OR"),
        makeWhere("d", "eq", "4", "OR"),
      ];
      const result = convertWhereToMikroOrm(where);
      expect(result).toEqual({
        $and: [
          { a: { $eq: "1" } },
          { b: { $eq: "2" } },
          {
            $or: [{ c: { $eq: "3" } }, { d: { $eq: "4" } }],
          },
        ],
      });
    });
    it("should flatten when only one branch exists", () => {
      const where = [makeWhere("a", "eq", "1", "OR")];
      const result = convertWhereToMikroOrm(where);
      expect(result).toEqual({ a: { $eq: "1" } });
    });
  });
  describe("case-insensitive mode", () => {
    it("normalizes string equality through a LOWER expression", () => {
      const result = convertWhereToMikroOrm([
        makeWhere("email", "eq", "User@Example.COM", "AND", "insensitive"),
      ]) as {
        $and: Record<string, unknown>[];
      };
      const condition = result.$and[0];
      const key = Reflect.ownKeys(condition)[0];
      expect(Raw.getKnownFragment(key)).toMatchObject({ sql: "lower(??)" });
      expect(Reflect.get(condition, key)).toEqual({
        $eq: "user@example.com",
      });
    });
    it("normalizes string arrays for in queries", () => {
      const result = convertWhereToMikroOrm([
        makeWhere(
          "email",
          "in",
          ["A@Example.COM", "B@Example.COM"],
          "AND",
          "insensitive",
        ),
      ]) as {
        $and: Record<string, unknown>[];
      };
      const condition = result.$and[0];
      const key = Reflect.ownKeys(condition)[0];
      expect(Reflect.get(condition, key)).toEqual({
        $in: ["a@example.com", "b@example.com"],
      });
    });
    it("uses the resolved database field name in LOWER expressions", () => {
      const result = convertWhereToMikroOrm(
        [makeWhere("displayName", "eq", "Alice", "AND", "insensitive")],
        (field) => (field === "displayName" ? "display_name" : field),
      ) as {
        $and: Record<string, unknown>[];
      };
      const condition = result.$and[0];
      const key = Reflect.ownKeys(condition)[0];
      expect(Raw.getKnownFragment(key)?.params).toEqual(["display_name"]);
      expect(Reflect.get(condition, key)).toEqual({ $eq: "alice" });
    });
  });
  describe("operator mapping", () => {
    const testOperator = (
      operator: string,
      mikroOp: string,
      value: unknown = "test",
    ) => {
      const where = [makeWhere("f", operator, value)];
      const result = convertWhereToMikroOrm(where);
      expect(result).toEqual({ $and: [{ f: { [mikroOp]: value } }] });
    };
    it("eq → $eq", () => {
      testOperator("eq", "$eq");
    });
    it("ne → $ne", () => {
      testOperator("ne", "$ne");
    });
    it("lt → $lt", () => {
      testOperator("lt", "$lt", 10);
    });
    it("lte → $lte", () => {
      testOperator("lte", "$lte", 10);
    });
    it("gt → $gt", () => {
      testOperator("gt", "$gt", 10);
    });
    it("gte → $gte", () => {
      testOperator("gte", "$gte", 10);
    });
    it("in → $in", () => {
      testOperator("in", "$in", [1, 2]);
    });
    it("not_in → $nin", () => {
      testOperator("not_in", "$nin", [1, 2]);
    });
    it("contains → $like %value%", () => {
      const result = convertWhereToMikroOrm([
        makeWhere("name", "contains", "test"),
      ]);
      expect(result).toEqual({ $and: [{ name: { $like: "%test%" } }] });
    });
    it("starts_with → $like value%", () => {
      const result = convertWhereToMikroOrm([
        makeWhere("name", "starts_with", "test"),
      ]);
      expect(result).toEqual({ $and: [{ name: { $like: "test%" } }] });
    });
    it("ends_with → $like %value", () => {
      const result = convertWhereToMikroOrm([
        makeWhere("name", "ends_with", "test"),
      ]);
      expect(result).toEqual({ $and: [{ name: { $like: "%test" } }] });
    });
  });
  describe("string type validation", () => {
    it("should throw when contains receives a non-string value", () => {
      expect(() =>
        convertWhereToMikroOrm([makeWhere("f", "contains", 123)]),
      ).toThrow("Value must be a string");
    });
    it("should throw when starts_with receives a non-string value", () => {
      expect(() =>
        convertWhereToMikroOrm([makeWhere("f", "starts_with", 123)]),
      ).toThrow("Value must be a string");
    });
    it("should throw when ends_with receives a non-string value", () => {
      expect(() =>
        convertWhereToMikroOrm([makeWhere("f", "ends_with", 123)]),
      ).toThrow("Value must be a string");
    });
    it.each(["in", "not_in"])(
      "should throw when %s receives a non-array value",
      (operator) => {
        expect(() =>
          convertWhereToMikroOrm([makeWhere("f", operator, "value")]),
        ).toThrow(`Value must be an array for operator "${operator}"`);
      },
    );
  });
  describe("unsupported operator", () => {
    it("should throw on unknown operator", () => {
      expect(() =>
        convertWhereToMikroOrm([makeWhere("f", "unknown_op", "x")]),
      ).toThrow("Unsupported operator: unknown_op");
    });
  });
});
