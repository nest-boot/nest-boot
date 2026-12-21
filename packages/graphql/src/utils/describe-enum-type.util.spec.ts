import "reflect-metadata";

import { describeEnumType } from "./describe-enum-type.util.js";

it("rejects incomplete documentation before attaching metadata", () => {
  enum Status {
    OPEN = "open",
  }
  const options = { name: "Status", description: "Issue status." };
  const declareStatus = (description: string) => {
    describeEnumType(Status, {
      ...options,
      valuesMap: { OPEN: { description } },
    });
  };

  expect(() => {
    declareStatus(" ");
  }).toThrow("Status.OPEN");
  declareStatus("Open.");
  expect(() => {
    declareStatus("Again.");
  }).toThrow("already been described");
});
