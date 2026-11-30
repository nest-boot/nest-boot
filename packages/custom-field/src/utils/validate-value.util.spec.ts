import { CustomFieldType as T } from "../enums/custom-field-type.enum.js";
import type { JsonValue } from "../types/json-value.type.js";
import { parseValidations } from "./parse-validations.util.js";
import { validateValue } from "./validate-value.util.js";

it("validates scalar and list values using the same rules", () => {
  const choices = parseValidations(T.TEXT_LIST, {
    options: [{ id: "a", label: "Alpha" }],
  });
  const pattern = parseValidations(T.TEXT_LIST, { regex: "^[a-z]+$" });
  expect(() => {
    validateValue(T.TEXT_LIST, choices, '["a"]');
  }).not.toThrow();
  expect(() => {
    validateValue(T.TEXT_LIST, pattern, '["Alpha"]');
  }).toThrow("regex");
  expect(() => {
    validateValue(T.TEXT_LIST, choices, '["b"]');
  }).toThrow("options");
  expect(() => {
    validateValue(T.INTEGER_LIST, { min: 1 }, "[0]");
  }).toThrow("min");
  expect(() => {
    validateValue(T.INTEGER_LIST, { min: 1, max: 5 }, "[1,6]");
  }).toThrow();
  expect(() => {
    validateValue(T.INTEGER, {}, "1.5");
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
    validateValue(T.MONEY, {}, '{"currency":"CNY","amount":"10.00"}');
  }).not.toThrow();
  expect(() => {
    validateValue(T.MONEY, {}, '{"currency":"CNY","amount":10}');
  }).toThrow();
});

it("counts UTF-8 bytes for text, URLs and serialized JSON", () => {
  const text = "é".repeat(32768);
  const json = { text: "é".repeat((131072 - 12) / 2) + "x" };
  const url = "https://example.org/".padEnd(2048, "a");
  for (const type of [T.TEXT, T.TEXTAREA]) {
    validateValue(type, {}, text);
    expect(() => {
      validateValue(type, {}, text + "x");
    }).toThrow();
  }
  validateValue(T.JSON, {}, JSON.stringify(json));
  expect(() =>
    validateValue(T.JSON, {}, " ".repeat(128 * 1024) + "{}"),
  ).toThrow();
  expect(() => {
    validateValue(T.JSON, {}, JSON.stringify({ text: json.text + "x" }));
  }).toThrow();
  validateValue(T.URL, {}, url);
  expect(() => {
    validateValue(T.URL_LIST, {}, JSON.stringify([url + "x"]));
  }).toThrow();
  expect(validateValue(T.URL, {}, " https://example.org ")).toBe(
    "https://example.org",
  );
  for (const uri of [
    "mailto:test@example.org",
    "tel:+12025550100",
    "sms:+12025550100",
  ]) {
    validateValue(T.URL, {}, uri);
  }
  expect(() => {
    validateValue(T.URL, {}, "ftp://example.org");
  }).toThrow();
  expect(() => {
    validateValue(T.TEXT, {}, "a\nb");
  }).toThrow();
  validateValue(T.TEXTAREA, {}, "a\nb");
});

it("enforces list count, item size and total serialized size independently", () => {
  const items: string[] = Array.from({ length: 128 }, () => "x");
  validateValue(T.TEXT_LIST, {}, JSON.stringify(items));
  expect(() => {
    validateValue(T.TEXT_LIST, {}, JSON.stringify([...items, "x"]));
  }).toThrow("Lists allow at most 128 items");
  expect(() => {
    validateValue(T.TEXT_LIST, {}, JSON.stringify(["x".repeat(65537)]));
  }).toThrow();
  const full = "x".repeat(65536);
  const list = Array.from({ length: 32 }, () => full);
  // The 32 JSON strings have 97 bytes of delimiters in total.
  list[0] = full.slice(97);
  validateValue(T.TEXT_LIST, {}, JSON.stringify(list));
  list[0] += "x";
  expect(() => {
    validateValue(T.TEXT_LIST, {}, JSON.stringify(list));
  }).toThrow();
});

it("enforces decimal range and precision and safe integer bounds", () => {
  validateValue(
    T.INTEGER_LIST,
    {},
    JSON.stringify([Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]),
  );
  expect(() => {
    validateValue(T.INTEGER, {}, String(Number.MAX_SAFE_INTEGER + 1));
  }).toThrow();
  validateValue(T.DECIMAL_LIST, {}, "[-9999999999999,1e-9,1.234567891]");
  for (const value of [-1e13, 1e13, 1e-10, 1.2345678912]) {
    expect(() => {
      validateValue(T.DECIMAL, {}, String(value));
    }).toThrow();
  }
});

it.each([
  [T.INTEGER, T.INTEGER_LIST, "1.0000000000000001", "1200e-2", 12],
  [T.INTEGER, T.INTEGER_LIST, "1e-400", "0e-400", 0],
  [T.DECIMAL, T.DECIMAL_LIST, "0.100000000000000001", "100e-11", 1e-9],
] as const)(
  "checks exact %s precision before conversion (%s, %s)",
  (type, list, invalid, valid, expected) => {
    expect(() => validateValue(type, {}, invalid)).toThrow();
    expect(() => validateValue(list, {}, `[${invalid}]`)).toThrow();
    expect(() => validateValue(list, {}, JSON.stringify([valid]))).toThrow();
    expect(validateValue(type, {}, valid)).toBe(expected);
    expect(validateValue(list, {}, `[${valid}]`)).toEqual([expected]);
  },
);

it("requires flat lists and JSON numeric spelling for number fields", () => {
  expect(() => validateValue(T.INTEGER, {}, "0x10")).toThrow();
  expect(() => validateValue(T.TEXT_LIST, {}, '[["text"]]')).toThrow(
    "Expected a list of scalar values",
  );
  expect(() => validateValue(T.TEXT_LIST, {}, '[{"text":"value"}]')).toThrow(
    "Expected a list of scalar values",
  );
});

it("requires nonempty text and lists while preserving valid falsy and JSON values", () => {
  for (const [type, value] of [
    [T.TEXT, ""],
    [T.TEXTAREA, ""],
    [T.INTEGER_LIST, "[]"],
  ] satisfies [T, string][]) {
    expect(() => {
      validateValue(type, { required: true }, value);
    }).toThrow("required");
    validateValue(type, {}, value);
  }
  validateValue(T.INTEGER, { required: true }, "0");
  validateValue(T.BOOLEAN, { required: true }, "false");
  validateValue(T.JSON, { required: true }, "[]");
  validateValue(T.JSON, { required: true }, '""');
});

it.each(["\0", "\uD800", "\uDC00"])(
  "rejects characters PostgreSQL cannot store (%j)",
  (character) => {
    const text = `before${character}after`;
    const url = `https://example.org/${text}`;
    for (const [type, value] of [
      [T.TEXT, text],
      [T.TEXTAREA, text],
      [T.TEXT_LIST, [text]],
      [T.URL, url],
      [T.URL_LIST, [url]],
      [T.JSON, text],
      [T.JSON, { nested: [text] }],
      [T.JSON, { nested: [{ [text]: true }] }],
    ] satisfies [T, JsonValue][]) {
      expect(() => {
        validateValue(
          type,
          {},
          typeof value === "string" && type !== T.JSON
            ? value
            : JSON.stringify(value),
        );
      }).toThrow();
    }
  },
);

it("preserves supplementary Unicode characters and literal escape sequences", () => {
  const text = "😀\\u0000\\ud800";
  validateValue(T.TEXT, {}, text);
  validateValue(T.JSON, {}, JSON.stringify({ [text]: [text, null] }));
});

it.each([
  ["[", "]", "[]"],
  ['{"child":', "}", "{}"],
])(
  "allows 32 containers and rejects a thirty-third, including an empty container (%s)",
  (open, close, empty) => {
    const input = open.repeat(32) + "1" + close.repeat(32);
    expect(validateValue(T.JSON, {}, input)).toEqual(JSON.parse(input));
    const emptyChild = open.repeat(32) + empty + close.repeat(32);
    expect(() => validateValue(T.JSON, {}, emptyChild)).toThrow(
      "JSON nesting exceeds 32 levels",
    );
  },
);

it("rejects excessive nesting before the unfinished document is decoded", () => {
  expect(() => validateValue(T.JSON, {}, "[".repeat(33))).toThrow(
    "JSON nesting exceeds 32 levels",
  );
});

it("decodes tokens spanning chunks and accepts brackets inside strings", () => {
  const value = {
    note: '["]😀'.repeat(4000),
    constructor: [{ prototype: 1, constructor: "ordinary value" }],
  };
  expect(validateValue(T.JSON, {}, JSON.stringify(value))).toEqual(value);
});

it.each(["", "[", "1e+", "1 2", "[1,]", '{"a":"unfinished'])(
  "rejects incomplete or trailing JSON (%j)",
  (input) => {
    expect(() => validateValue(T.JSON, {}, input)).toThrow("Invalid JSON");
  },
);

it.each([
  ['{"nested":{"__proto__":1,"keep":2}}', '["nested","__proto__"]'],
  [
    '{"nested":[{"constructor":{"prototype":{}}}]}',
    '["nested",0,"constructor","prototype"]',
  ],
])("rejects forbidden keys at their decoded path (%s)", (input, path) => {
  expect(() => validateValue(T.JSON, {}, input)).toThrow(
    `Invalid json value at ${path}: This JSON key is reserved`,
  );
});

it.each([
  ["null", "Use null to clear a field"],
  ["9007199254740993", "JSON number loses precision"],
  ["1e-400", "JSON number loses precision"],
  ['{"nested":[1e400]}', 'at ["nested",0]: Invalid JSON number'],
])("rejects JSON values that cannot be stored (%s)", (input, message) => {
  expect(() => validateValue(T.JSON, {}, input)).toThrow(message);
});

it("preserves equivalent JSON number spellings and accepts exact numeric strings", () => {
  expect(
    validateValue(
      T.JSON,
      {},
      '[120e-2, -0e-400, 9.007199254740992e15, "9007199254740993"]',
    ),
  ).toEqual([1.2, -0, 9007199254740992, "9007199254740993"]);
});
