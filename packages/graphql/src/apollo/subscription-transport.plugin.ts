/* eslint-disable @typescript-eslint/require-await -- Apollo plugin hooks return promises even for synchronous work. */
import type { ApolloServerPlugin } from "@apollo/server";
import { GraphQLError, OperationTypeNode } from "graphql";

import { SubscriptionRequest } from "./subscription-request.js";

// Reject a mismatched transport before any application operation hooks run.
export const subscriptionTransportPlugin: ApolloServerPlugin = {
  async requestDidStart() {
    return {
      didResolveOperation({ request, operation }) {
        // Throw synchronously before Apollo starts the remaining operation hooks.
        const sse = request.http instanceof SubscriptionRequest;
        if (sse !== (operation?.operation === OperationTypeNode.SUBSCRIPTION)) {
          throw new GraphQLError(
            sse
              ? "Only subscriptions can use text/event-stream."
              : "Subscriptions require POST with Accept: text/event-stream.",
            { extensions: { code: "BAD_REQUEST", http: { status: 400 } } },
          );
        }
        return Promise.resolve();
      },
    };
  },
};
