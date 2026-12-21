import { describeEnumType, GraphQLModule } from "../index.js";

enum Status {
  READY = "ready",
  DONE = "done",
}

const options = { name: "Status", description: "Lifecycle status." };
const member = { description: "Documented state." };

it("checks member names against the enum keys, not its runtime values", () => {
  describeEnumType(Status, {
    ...options,
    valuesMap: { READY: member, DONE: member },
  });
  GraphQLModule.forFeature({ enums: [Status] });
  const old = {
    type: Status,
    ...options,
    valuesMap: { READY: member, DONE: member },
  };
  // @ts-expect-error Metadata objects are not enum references.
  GraphQLModule.forFeature({ enums: [old] });
  describeEnumType(Status, {
    ...options,
    // @ts-expect-error The DONE member also needs documentation.
    valuesMap: { READY: member },
  });
  describeEnumType(Status, {
    ...options,
    // @ts-expect-error The runtime value is not a member name.
    valuesMap: { READY: member, DONE: member, ready: member },
  });
  describeEnumType(Status, {
    ...options,
    // @ts-expect-error Each member needs a description.
    valuesMap: { READY: member, DONE: {} },
  });
});
