import { CustomFieldType as T } from "../enums/custom-field-type.enum.js";
import { parseValidations } from "./parse-validations.util.js";
import { validateValue } from "./validate-value.util.js";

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
