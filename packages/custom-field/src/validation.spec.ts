import { CustomFieldType as T } from "./custom-field-type.js";
import {
  changesSchema,
  parseValidations,
  validateValue,
} from "./validation.js";

it("validates scalar and list values using the same rules", () => {
  const rules = parseValidations(
    T.TEXT_LIST,
    { options: [{ id: "a", label: "Alpha" }], regex: "^[a-z]+$" },
    [],
  );
  expect(() => {
    validateValue(T.TEXT_LIST, rules, ["a"]);
  }).not.toThrow();
  expect(() => {
    validateValue(T.TEXT_LIST, rules, ["Alpha"]);
  }).toThrow();
  expect(() => {
    validateValue(T.INTEGER_LIST, { min: 1, max: 5 }, [1, 6]);
  }).toThrow();
  expect(() => {
    validateValue(T.INTEGER, {}, 1.5);
  }).toThrow();
  expect(() => {
    validateValue(T.DATE, {}, "2024-02-29");
  }).not.toThrow();
  expect(() => {
    validateValue(T.DATE, {}, "2025-02-29");
  }).toThrow();
  expect(() => {
    validateValue(T.DATETIME, {}, "2025-01-01T00:00:00");
  }).toThrow();
  expect(() => {
    validateValue(T.DATETIME, {}, "2025-01-01T00:00:00+08:00");
  }).not.toThrow();
  expect(() => {
    validateValue(T.MONEY, {}, { currency: "CNY", amount: "10.00" });
  }).not.toThrow();
  expect(() => {
    validateValue(T.MONEY, {}, { currency: "CNY", amount: 10 });
  }).toThrow();
});
it("rejects invalid definition rules before a value is written", () => {
  expect(() => parseValidations(T.TEXT, { regex: "[" }, [])).toThrow();
  expect(() => parseValidations(T.INTEGER, { min: 5, max: 1 }, [])).toThrow();
  expect(() =>
    parseValidations(
      T.TEXT,
      {
        options: [
          { id: "a", label: "1" },
          { id: "a", label: "2" },
        ],
      },
      [],
    ),
  ).toThrow();
  expect(() => parseValidations(T.ENTITY_REFERENCE, {}, ["Issue"])).toThrow();
  expect(() =>
    parseValidations(
      T.ENTITY_REFERENCE_LIST,
      { target_entity_type: "Project" },
      ["Issue"],
    ),
  ).toThrow();
  expect(() =>
    parseValidations(T.ENTITY_REFERENCE_LIST, { target_entity_type: "Issue" }, [
      "Issue",
    ]),
  ).not.toThrow();
});

it("allows every required definition to be supplied in one owner write", () => {
  const changes = Array.from({ length: 129 }, (_, index) => ({
    key: `field_${String(index)}`,
    value: index,
  }));
  expect(changesSchema.parse(changes)).toHaveLength(129);
});
