import { createHash } from "node:crypto";

import { Logger } from "@nest-boot/logger";
import { parse } from "graphql";

import { GraphQLLoggerPlugin } from "./graphql-logger.plugin.js";

it.each([
  { source: "{ me }", type: "query", name: undefined },
  {
    source: "query User { me } mutation Save { save }",
    type: "mutation",
    name: "Save",
  },
  {
    source: "subscription Updated { updated }",
    type: "subscription",
    name: "Updated",
  },
])(
  "assigns only the selected $type metadata to the request logger",
  ({ source, type, name }) => {
    const assign = vi.fn();
    const plugin = new GraphQLLoggerPlugin({ assign } as unknown as Logger);
    const run = type === "subscription" ? plugin.onSubscribe : plugin.onExecute;
    run({ args: { document: parse(source), operationName: name } });
    expect(assign).toHaveBeenCalledExactlyOnceWith({
      operation: {
        id: createHash("sha256").update(source).digest("hex"),
        type,
        name,
      },
    });
  },
);
