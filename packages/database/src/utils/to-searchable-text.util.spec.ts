import { toSearchableText } from "./to-searchable-text.util.js";

describe("toSearchableText", () => {
  it("joins multilingual tokens in order with one space", () => {
    expect(toSearchableText("  你好世界， Hello!  Café 123  ")).toBe(
      "你好 世界 hello café 123",
    );
  });

  it.each(["", "  ", "!!! 🎉"])("returns null without words: %j", (input) => {
    expect(toSearchableText(input)).toBeNull();
  });
});
