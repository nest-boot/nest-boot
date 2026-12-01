import { CustomFieldType as T } from "../enums/custom-field-type.enum.js";
import { parseValidations } from "./parse-validations.util.js";

it.each([T.TEXT, T.TEXT_LIST])(
  "requires at least one option when options are supplied for %s",
  (type) => {
    const required = { required: true };
    const singleOption = {
      ...required,
      options: [{ id: "a", label: "Alpha" }],
    };
    expect(() =>
      parseValidations(type, { ...required, options: [] }),
    ).toThrow();
    expect(parseValidations(type, required)).toEqual(required);
    expect(parseValidations(type, singleOption)).toEqual(singleOption);
  },
);

it.each([T.TEXT, T.TEXT_LIST])("allows up to 128 options for %s", (type) => {
  const options = Array.from({ length: 128 }, (_, index) => ({
    id: String(index),
    label: String(index),
  }));
  expect(parseValidations(type, { options }).options).toHaveLength(128);
  expect(() =>
    parseValidations(type, {
      options: [...options, { id: "extra", label: "Extra" }],
    }),
  ).toThrow();
});

it("rejects invalid definition rules before a value is written", () => {
  expect(() =>
    parseValidations(T.INTEGER, { min: Number.MAX_SAFE_INTEGER + 1 }),
  ).toThrow();
  expect(() => parseValidations(T.DECIMAL, { max: 1e13 })).toThrow();
  expect(() =>
    parseValidations(T.TEXT, { options: [{ id: "a\nb", label: "Two lines" }] }),
  ).toThrow();
  expect(() => parseValidations(T.TEXT, { regex: "[" })).toThrow();
  expect(() => parseValidations(T.INTEGER, { min: 5, max: 1 })).toThrow();
  expect(() =>
    parseValidations(T.TEXT, {
      options: [
        { id: "a", label: "1" },
        { id: "a", label: "2" },
      ],
    }),
  ).toThrow();
});

it("rejects invalid PostgreSQL strings in stored definition rules", () => {
  for (const rules of [
    { regex: "\0" },
    { options: [{ id: "\uD800", label: "label" }] },
    { options: [{ id: "id", label: "\0" }] },
    { options: [{ id: "id", label: "label", color: "\uDC00" }] },
  ]) {
    expect(() => parseValidations(T.TEXT, rules)).toThrow(
      "Invalid custom field validations",
    );
  }
});
