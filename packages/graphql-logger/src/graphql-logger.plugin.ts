import { createHash } from "node:crypto";

import { type GraphQLPlugin, Plugin } from "@nest-boot/graphql";
import { Logger } from "@nest-boot/logger";
import { type ExecutionArgs, getOperationAST, print } from "graphql";

/** Add operation metadata to the request logger for HTTP and SSE. */
@Plugin()
export class GraphQLLoggerPlugin implements GraphQLPlugin {
  constructor(private readonly logger: Logger) {}

  readonly onExecute = ({
    args: { document, operationName },
  }: {
    args: Pick<ExecutionArgs, "document" | "operationName">;
  }) => {
    const operation = getOperationAST(document, operationName);
    this.logger.assign({
      operation: {
        id: createHash("sha256")
          .update(document.loc?.source.body ?? print(document))
          .digest("hex"),
        name: operation?.name?.value,
        type: operation?.operation,
      },
    });
  };
  readonly onSubscribe = this.onExecute;
}
