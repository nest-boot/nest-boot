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

it("rejects invalid definition rules before a value is written", () => {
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
