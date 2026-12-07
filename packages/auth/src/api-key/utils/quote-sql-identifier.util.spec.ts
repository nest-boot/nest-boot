import { quoteSqlIdentifier } from "./quote-sql-identifier.util.js";

describe("quoteSqlIdentifier", () => {
  it("quotes SQL identifiers and escapes embedded double quotes", () => {
    expect(quoteSqlIdentifier("owner_id")).toBe('"owner_id"');
    expect(quoteSqlIdentifier('col"name')).toBe('"col""name"');
  });
});
