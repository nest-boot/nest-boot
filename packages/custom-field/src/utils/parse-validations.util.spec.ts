import { CustomFieldType as T } from "../enums/custom-field-type.enum.js";
import { parseValidations } from "./parse-validations.util.js";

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
