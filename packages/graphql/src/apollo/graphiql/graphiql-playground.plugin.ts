/* eslint-disable @typescript-eslint/require-await -- Apollo plugin hooks return promises even for synchronous work. */
import { ApolloServerPlugin } from "@apollo/server";

import { GraphiQLHTMLFactory } from "./graphiql-html.factory.js";
import type { GraphiQLOptions } from "./interfaces/graphi-ql-options.interface.js";

export class GraphiQLPlaygroundPlugin implements ApolloServerPlugin {
  private readonly graphiqlHTMLFactory = new GraphiQLHTMLFactory();

  constructor(private readonly options: GraphiQLOptions) {}

  async serverWillStart() {
    const html = this.graphiqlHTMLFactory.create(this.options);
    return {
      async renderLandingPage() {
        return { html };
      },
    };
  }
}
