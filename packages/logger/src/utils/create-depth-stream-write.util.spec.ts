import { createDepthStreamWrite } from "./create-depth-stream-write.util.js";

describe("createDepthStreamWrite", () => {
  it("follows Node util.inspect depth semantics for objects, arrays, and empty containers", () => {
    const line =
      JSON.stringify({
        emptyArr: [],
        emptyObj: {},
        items: [{ nested: { deep: 1 } }],
        level: 30,
        req: {
          headers: {
            host: "localhost",
            nested: { deep: 1 },
          },
          method: "GET",
        },
      }) + "\n";

    expect(JSON.parse(createDepthStreamWrite(0)(line))).toEqual({
      emptyArr: [],
      emptyObj: {},
      items: "[Array]",
      level: 30,
      req: "[Object]",
    });

    expect(JSON.parse(createDepthStreamWrite(1)(line))).toEqual({
      emptyArr: [],
      emptyObj: {},
      items: ["[Object]"],
      level: 30,
      req: {
        headers: "[Object]",
        method: "GET",
      },
    });

    expect(JSON.parse(createDepthStreamWrite(2)(line))).toEqual({
      emptyArr: [],
      emptyObj: {},
      items: [{ nested: "[Object]" }],
      level: 30,
      req: {
        headers: {
          host: "localhost",
          nested: "[Object]",
        },
        method: "GET",
      },
    });

    expect(createDepthStreamWrite(3)(line)).toBe(line);
  });

  it("preserves CRLF endings, clamps negative depth to 0, and ignores non-JSON lines", () => {
    const crlfLine = `${JSON.stringify({ nested: { a: 1 } })}\r\n`;
    const truncated = createDepthStreamWrite(-2)(crlfLine);

    expect(truncated).toBe('{"nested":"[Object]"}\r\n');
    expect(createDepthStreamWrite(2)("not-json\n")).toBe("not-json\n");
  });

  it("preserves exact large integer tokens when truncating an unrelated deep field", () => {
    const line =
      '{"id":9007199254740993,"nested":{"big":9007199254740995,"deeper":{"a":1}}}\n';

    const truncated = createDepthStreamWrite(1)(line);

    expect(truncated).toBe(
      '{"id":9007199254740993,"nested":{"big":9007199254740995,"deeper":"[Object]"}}\n',
    );
  });

  it("ignores braces inside escaped strings and handles very deep JSON without overflowing the stack", () => {
    const withBracesInStrings =
      '{"msg":"escaped \\"{\\\\\\"a\\\\\\":[1,2]}\\" text","nested":{"deeper":{"x":1}}}\n';
    expect(createDepthStreamWrite(1)(withBracesInStrings)).toBe(
      '{"msg":"escaped \\"{\\\\\\"a\\\\\\":[1,2]}\\" text","nested":{"deeper":"[Object]"}}\n',
    );

    const nesting = 20_000;
    const veryDeepLine = `{"id":9007199254740993,"deep":${'{"a":'.repeat(nesting)}1${"}".repeat(nesting)}}\n`;
    expect(createDepthStreamWrite(0)(veryDeepLine)).toBe(
      '{"id":9007199254740993,"deep":"[Object]"}\n',
    );
  });
});
